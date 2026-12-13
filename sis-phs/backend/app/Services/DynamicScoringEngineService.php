<?php

namespace App\Services;

use App\Helpers\CacheBooster;
use App\Models\ScoringConfig;
use App\Models\Survey;
use Illuminate\Support\Facades\DB;

class DynamicScoringEngineService
{
    /**
     * Evaluate and persist survey scoring based on dynamic database matrix.
     */
    public static function evaluateAndPersist(string|Survey $survey): array
    {
        $instance = new self();
        return $instance->evaluateSurvey($survey);
    }

    /**
     * Evaluate survey and save results to summary tables.
     */
    public function evaluateSurvey(string|Survey $surveyInput): array
    {
        // 1. Resolve survey
        if ($surveyInput instanceof Survey) {
            $surveyId = $surveyInput->id;
        } else {
            $surveyId = (string) $surveyInput;
        }

        $survey = DB::table('trx_surveys as s')
            ->join('users as u', 's.surveyor_user_id', '=', 'u.id')
            ->join('mstr_respondents as r', 's.respondent_id', '=', 'r.id')
            ->leftJoin('mstr_households as h', 'r.household_id', '=', 'h.id')
            ->leftJoin('reg_villages as hv', 'h.village_id', '=', 'hv.id')
            ->where('s.id', $surveyId)
            ->select([
                's.id as survey_id',
                's.period_id',
                's.status',
                's.submitted_at',
                's.created_at',
                's.age_at_survey',
                's.surveyor_user_id',
                'r.id as respondent_id',
                'r.household_id',
                'r.gender',
                DB::raw('COALESCE(u.district_id, hv.district_id) as district_id'),
                DB::raw('COALESCE(u.puskesmas_id, (SELECT fv.faskes_id FROM mstr_faskes_villages fv WHERE fv.village_id = COALESCE(u.village_id, h.village_id) LIMIT 1)) as puskesmas_id'),
                DB::raw('COALESCE(u.village_id, h.village_id) as village_id'),
                DB::raw("YEAR(COALESCE(s.submitted_at, s.created_at)) as survey_year"),
                DB::raw("CASE WHEN MONTH(COALESCE(s.submitted_at, s.created_at)) <= 6 THEN 'semester-1' ELSE 'semester-2' END as survey_period")
            ])
            ->first();

        if (!$survey) {
            return [];
        }

        // 2. Load scoring configuration strictly for this survey period
        $config = $this->resolveScoringConfig((int) $survey->period_id);

        // 3. Load answers for this survey
        $answers = DB::table('trx_survey_answers as a')
            ->join('mstr_yearly_question_items as yqi', 'a.yearly_question_item_id', '=', 'yqi.id')
            ->join('mstr_questions as q', 'yqi.question_id', '=', 'q.id')
            ->leftJoin('mstr_question_options as o', 'a.answer_option_id', '=', 'o.id')
            ->where('a.survey_id', $surveyId)
            ->select([
                'q.id as question_id',
                'q.code as question_code',
                'q.indicator_id',
                'q.indicator as legacy_indicator_name',
                'q.min_age',
                'q.max_age',
                'o.value as option_value',
                'a.answer_text',
            ])
            ->get();

        $answersByQuestionId = [];
        foreach ($answers as $ans) {
            $answersByQuestionId[$ans->question_id] = $ans;
        }

        // 4. Evaluate using rules if configured, or fallback gracefully
        $evaluatedIndicators = [];
        $age = (int) $survey->age_at_survey;
        $gender = strtoupper(trim((string) $survey->gender));

        $hasMatchingRules = false;
        if ($config && $config->rules && $config->rules->isNotEmpty()) {
            // Check if any rule actually matches questions in this survey
            $ruleQuestionIds = $config->rules->pluck('question_id')->all();
            $surveyQuestionIds = $answers->pluck('question_id')->all();
            if (array_intersect($ruleQuestionIds, $surveyQuestionIds)) {
                $hasMatchingRules = true;
            }
        }

        if ($hasMatchingRules) {
            // Group rules by indicator
            $rulesByIndicator = $config->rules->groupBy('indicator_id');
            $scoringIndicatorsByInd = $config->scoringIndicators ? $config->scoringIndicators->keyBy('indicator_id') : collect();

            foreach ($rulesByIndicator as $indicatorId => $rules) {
                $indicator = $rules->first()->indicator;
                // Ignore inactive indicators (Q-M2)
                if ($indicator && !$indicator->is_active) {
                    continue;
                }

                $indName = $indicator ? $indicator->name : ('Indikator ' . $indicatorId);
                $indSetting = $scoringIndicatorsByInd->get($indicatorId);
                $logic = $indSetting ? $indSetting->logic : 'ALL';

                // Determine minAge from question or rules
                $minAge = (int) $rules->map(fn ($r) => $r->question?->min_age ?? $r->target_min_age)->min();

                $ruleResults = [];
                $hasApplicableRule = false;

                foreach ($rules as $rule) {
                    // Ignore rule if associated question is inactive (Q-M2)
                    if ($rule->question && !$rule->question->is_active) {
                        continue;
                    }

                    $ruleMinAge = $rule->question?->min_age ?? $rule->target_min_age;
                    $ruleMaxAge = $rule->question?->max_age ?? $rule->target_max_age;

                    // Check age filter
                    if ($age < $ruleMinAge) {
                        continue;
                    }
                    if ($ruleMaxAge !== null && $ruleMaxAge > 0 && $age > $ruleMaxAge) {
                        continue;
                    }

                    // Check gender filter
                    if ($rule->target_gender && $rule->target_gender !== 'ALL' && $gender && $gender !== $rule->target_gender) {
                        continue;
                    }

                    $ans = $answersByQuestionId[$rule->question_id] ?? null;

                    if (!$ans) {
                        if (($rule->when_not_asked ?? 'SKIP') === 'SKIP' || ($rule->question && !$rule->question->is_active)) {
                            continue; // Skip this condition when question was hidden / not asked or inactive
                        }
                        $hasApplicableRule = true;
                        $ruleResults[] = false;
                        continue;
                    }

                    $hasApplicableRule = true;
                    $rawVal = strtoupper(trim((string) ($ans->option_value ?: $ans->answer_text)));
                    $passingValues = is_array($rule->passing_values)
                        ? array_map('strtoupper', $rule->passing_values)
                        : ['Y'];

                    $passed = in_array($rawVal, $passingValues, true);
                    $ruleResults[] = $passed;
                }

                $isApplicable = $hasApplicableRule && count($ruleResults) > 0;
                if ($isApplicable) {
                    if ($logic === 'ANY') {
                        $isHealthy = in_array(true, $ruleResults, true);
                    } else {
                        // ALL
                        $isHealthy = !in_array(false, $ruleResults, true);
                    }
                } else {
                    $isHealthy = false;
                }

                $evaluatedIndicators[] = [
                    'indicator_id' => $indicatorId,
                    'indicator_name' => $indName,
                    'min_age' => $minAge,
                    'is_applicable' => $isApplicable ? 1 : 0,
                    'is_healthy' => ($isApplicable && $isHealthy) ? 1 : 0,
                    'weight' => (float) ($rules->first()->weight ?? 1.0),
                ];
            }
        } else {
            // Backward-compatible fallback for dynamic/test questions without matrix rules
            $indicatorsGrouped = [];
            foreach ($answers as $ans) {
                $indName = $ans->legacy_indicator_name ?: 'Umum';
                if (!isset($indicatorsGrouped[$indName])) {
                    $indicatorsGrouped[$indName] = [
                        'indicator_id' => $ans->indicator_id,
                        'indicator_name' => $indName,
                        'min_age' => (int) $ans->min_age,
                        'is_applicable' => 0,
                        'is_healthy' => 1,
                        'weight' => 1.0,
                    ];
                }

                $val = strtoupper(trim((string) ($ans->option_value ?: $ans->answer_text)));
                if (!in_array($val, ['Y', 'N'], true)) {
                    continue;
                }

                $indicatorsGrouped[$indName]['is_applicable'] = 1;
                if ($val === 'N') {
                    $indicatorsGrouped[$indName]['is_healthy'] = 0;
                }
            }

            foreach ($indicatorsGrouped as $ind) {
                $evaluatedIndicators[] = $ind;
            }
        }

        // 5. Aggregate Score based on calculation method
        $calcMethod = ($hasMatchingRules && $config) ? $config->calculation_method : 'UNWEIGHTED_RATIO';
        $totalApplicable = 0;
        $totalHealthy = 0;
        $totalApplicableWeight = 0;
        $totalHealthyWeight = 0;
        $isPhsHealthy = true;

        foreach ($evaluatedIndicators as $ind) {
            $applicable = (int) $ind['is_applicable'];
            $healthy = (int) $ind['is_healthy'];
            $weight = (float) ($ind['weight'] ?? 1.0);

            $totalApplicable += $applicable;
            if ($applicable) {
                $totalHealthy += $healthy;
                $totalApplicableWeight += $weight;
                if ($healthy) {
                    $totalHealthyWeight += $weight;
                } else {
                    $isPhsHealthy = false;
                }
            }
        }

        if ($totalApplicable === 0) {
            $isPhsHealthy = false;
        }

        if ($calcMethod === 'WEIGHTED_SCORE') {
            $iksScore = $totalApplicableWeight > 0 ? ($totalHealthyWeight / $totalApplicableWeight) : 0;
        } elseif ($calcMethod === 'ALL_OR_NOTHING') {
            $iksScore = ($totalApplicable > 0 && $totalHealthy === $totalApplicable) ? 1.0 : 0.0;
        } else {
            // UNWEIGHTED_RATIO
            $iksScore = $totalApplicable > 0 ? ($totalHealthy / $totalApplicable) : 0;
        }

        // 6. Match scoring tiers
        $matchedTier = null;
        if ($hasMatchingRules && $config && $config->tiers && $config->tiers->isNotEmpty()) {
            foreach ($config->tiers->sortByDesc('min_score') as $tier) {
                $min = (float) $tier->min_score;
                $max = (float) $tier->max_score;
                if ($iksScore >= ($min - 0.0001) && $iksScore <= ($max + 0.0001)) {
                    $matchedTier = $tier;
                    break;
                }
            }
        }

        if ($matchedTier) {
            $isIksHealthy = ($matchedTier->tier_code === 'SEHAT');
            $isIksUnhealthy = ($matchedTier->tier_code !== 'SEHAT');
        } else {
            // Standard ratio threshold (score == 1.0 is healthy in traditional all-applicable ratio)
            $isIksHealthy = ($iksScore == 1.0);
            $isIksUnhealthy = ($iksScore < 1.0);
        }

        // 7. Persist to summary tables
        $isUnifiedHealthy = ($totalApplicable > 0 && $isPhsHealthy) ? 1 : 0;

        $indicatorInserts = [];
        foreach ($evaluatedIndicators as $ind) {
            $indicatorInserts[] = [
                'survey_id' => $survey->survey_id,
                'period_id' => $survey->period_id,
                'indicator_id' => $ind['indicator_id'] ?? null,
                'indicator_name' => $ind['indicator_name'],
                'district_id' => $survey->district_id,
                'puskesmas_id' => $survey->puskesmas_id,
                'village_id' => $survey->village_id,
                'survey_year' => $survey->survey_year,
                'survey_period' => $survey->survey_period,
                'status' => $survey->status,
                'submitted_at' => $survey->submitted_at,
                'min_age' => $ind['min_age'],
                'is_applicable' => $ind['is_applicable'],
                'is_healthy' => $ind['is_healthy'],
                'created_at' => now(),
                'updated_at' => now(),
            ];
        }

        DB::beginTransaction();
        try {
            // Determine is_latest: check if this survey is the latest for respondent in this period
            $isLatest = ($survey->status === 'VOID') ? 0 : 1;
            if ($isLatest && $survey->respondent_id && $survey->period_id) {
                $hasLater = DB::table('trx_surveys')
                    ->where('respondent_id', $survey->respondent_id)
                    ->where('period_id', $survey->period_id)
                    ->where('id', '!=', $survey->survey_id)
                    ->whereNotIn('status', ['DRAFT', 'VOID'])
                    ->where(function ($q) use ($survey) {
                        $submitted = $survey->submitted_at ?: $survey->created_at;
                        $q->where('submitted_at', '>', $submitted)
                          ->orWhere(function ($q2) use ($survey, $submitted) {
                              $q2->where('submitted_at', '=', $submitted)
                                 ->where('id', '>', $survey->survey_id);
                          });
                    })
                    ->exists();

                if ($hasLater) {
                    $isLatest = 0;
                } else {
                    // Mark earlier surveys for this respondent in this period as not latest
                    DB::table('summary_surveys')
                        ->where('respondent_id', $survey->respondent_id)
                        ->where('period_id', $survey->period_id)
                        ->where('survey_id', '!=', $survey->survey_id)
                        ->update(['is_latest' => 0]);
                }
            }

            DB::table('summary_surveys')->updateOrInsert(
                ['survey_id' => $survey->survey_id],
                [
                    'period_id' => $survey->period_id,
                    'respondent_id' => $survey->respondent_id,
                    'household_id' => $survey->household_id,
                    'surveyor_user_id' => $survey->surveyor_user_id,
                    'district_id' => $survey->district_id,
                    'puskesmas_id' => $survey->puskesmas_id,
                    'village_id' => $survey->village_id,
                    'survey_year' => $survey->survey_year,
                    'survey_period' => $survey->survey_period,
                    'status' => $survey->status,
                    'is_latest' => $isLatest,
                    'submitted_at' => $survey->submitted_at,
                    'age_at_survey' => $survey->age_at_survey,
                    'iks_score' => round($iksScore, 4),
                    'is_iks_healthy' => $isIksHealthy ? 1 : 0,
                    'is_iks_unhealthy' => $isIksUnhealthy ? 1 : 0,
                    'is_phs_healthy' => $isPhsHealthy ? 1 : 0,
                    'is_healthy' => $isUnifiedHealthy,
                    'total_applicable' => $totalApplicable,
                    'updated_at' => now(),
                    'created_at' => now(),
                ]
            );

            DB::table('summary_survey_indicators')->where('survey_id', $survey->survey_id)->delete();

            if (!empty($indicatorInserts)) {
                DB::table('summary_survey_indicators')->insert($indicatorInserts);
            }

            DB::commit();

            // Cache invalidation
            try {
                CacheBooster::refreshVersion("dashboard_kader_{$survey->surveyor_user_id}");
                if ($survey->puskesmas_id) {
                    CacheBooster::refreshVersion("dashboard_puskesmas_{$survey->puskesmas_id}");
                }
                CacheBooster::refreshVersion("dashboard_dinkes");
                CacheBooster::refreshVersion("reports");
            } catch (\Throwable $e) {
                // Ignore cache error in test or local env
            }

            return [
                'survey_id' => $survey->survey_id,
                'iks_score' => round($iksScore, 4),
                'tier_code' => $matchedTier?->tier_code ?? ($isIksHealthy ? 'SEHAT' : 'TIDAK_SEHAT'),
                'tier_label' => $matchedTier?->tier_label ?? ($isIksHealthy ? 'Keluarga Sehat' : 'Keluarga Tidak Sehat'),
                'is_iks_healthy' => $isIksHealthy,
                'is_iks_unhealthy' => $isIksUnhealthy,
                'is_phs_healthy' => $isPhsHealthy,
                'total_applicable' => $totalApplicable,
                'total_healthy' => $totalHealthy,
                'indicators' => $evaluatedIndicators,
            ];
        } catch (\Throwable $e) {
            DB::rollBack();
            throw $e;
        }
    }

    /**
     * Resolve active ScoringConfig for period.
     */
    protected function resolveScoringConfig(int $periodId): ?ScoringConfig
    {
        return ScoringConfig::with(['rules.indicator', 'rules.question', 'tiers', 'scoringIndicators'])
            ->where('period_id', $periodId)
            ->where('is_published', true)
            ->first();
    }

    /**
     * In-memory dynamic scoring simulation without database persistence.
     */
    public function simulate(int $periodId, int $age, string $gender, array $answers): array
    {
        $config = ScoringConfig::with(['rules.indicator', 'rules.question.options', 'tiers', 'scoringIndicators'])
            ->where('period_id', $periodId)
            ->first();

        if (!$config) {
            $config = ScoringConfig::with(['rules.indicator', 'rules.question.options', 'tiers', 'scoringIndicators'])
                ->where('is_published', true)
                ->first();
        }

        $questions = \App\Models\Question::with('options')->get()->keyBy('id');
        $questionsByCode = $questions->keyBy('code');

        $normalizedAnswers = [];
        foreach ($answers as $key => $val) {
            if ($val === null || $val === '') {
                continue;
            }
            if (is_numeric($key) && isset($questions[$key])) {
                $q = $questions[$key];
                $normalizedAnswers[$q->id] = (string) $val;
                $normalizedAnswers[$q->code] = (string) $val;
            } elseif (isset($questionsByCode[$key])) {
                $q = $questionsByCode[$key];
                $normalizedAnswers[$q->id] = (string) $val;
                $normalizedAnswers[$q->code] = (string) $val;
            } else {
                $normalizedAnswers[$key] = (string) $val;
            }
        }

        $rulesByIndicator = $config ? $config->rules->groupBy('indicator_id') : collect();
        $scoringIndicatorsByInd = $config && $config->scoringIndicators ? $config->scoringIndicators->keyBy('indicator_id') : collect();
        $allIndicators = \App\Models\Indicator::where('is_active', true)->orderBy('id')->get();

        $results = [];
        $totalApplicable = 0;
        $totalHealthy = 0;
        $hasPendingOverall = false;
        $adviceList = [];

        foreach ($allIndicators as $ind) {
            $rules = $rulesByIndicator->get($ind->id) ?? collect();
            $indSetting = $scoringIndicatorsByInd->get($ind->id);
            $logic = $indSetting ? $indSetting->logic : 'ALL';
            $advice = $indSetting?->advice_text ?: ($ind->description ?: "Edukasi pentingnya {$ind->name}");

            if ($rules->isEmpty()) {
                continue;
            }

            $minAge = (int) $rules->map(fn ($r) => $r->question?->min_age ?? $r->target_min_age)->min();
            if ($age < $minAge) {
                $results[] = [
                    'indicator_id' => $ind->id,
                    'code' => $ind->code,
                    'name' => $ind->name,
                    'status' => 'na',
                    'is_applicable' => false,
                    'is_healthy' => false,
                    'why' => "Tidak berlaku (usia < {$minAge})",
                    'advice' => $advice,
                ];
                continue;
            }

            $ruleStatuses = [];
            $whyParts = [];
            $hasPending = false;

            foreach ($rules as $rule) {
                $q = $rule->question;
                $qCode = $q ? $q->code : "Soal #{$rule->question_id}";
                $ansVal = $normalizedAnswers[$rule->question_id] ?? $normalizedAnswers[$qCode] ?? null;

                if ($ansVal === null || $ansVal === '') {
                    if (($rule->when_not_asked ?? 'SKIP') === 'SKIP') {
                        continue;
                    }
                    $hasPending = true;
                    $whyParts[] = "{$qCode} belum dijawab";
                    continue;
                }

                $passingValues = is_array($rule->passing_values)
                    ? array_map('strtoupper', $rule->passing_values)
                    : ['Y'];

                $rawUpper = strtoupper(trim((string) $ansVal));
                $isPass = in_array($rawUpper, $passingValues, true);

                if (!$isPass && $q) {
                    foreach ($q->options as $opt) {
                        if (strtoupper(trim($opt->label)) === $rawUpper && in_array(strtoupper(trim($opt->value)), $passingValues, true)) {
                            $isPass = true;
                            break;
                        }
                    }
                }

                $ruleStatuses[] = $isPass;
                $whyParts[] = "{$qCode} = {$ansVal}";
            }

            if (empty($ruleStatuses) && !$hasPending) {
                $status = 'na';
                $why = 'Semua syarat dilewati';
            } elseif ($hasPending && empty($ruleStatuses)) {
                $status = 'pend';
                $why = implode(' · ', $whyParts) ?: 'Belum lengkap';
                $hasPendingOverall = true;
            } else {
                $isHealthy = ($logic === 'ANY')
                    ? in_array(true, $ruleStatuses, true)
                    : !in_array(false, $ruleStatuses, true);

                $status = $isHealthy ? 'ok' : 'bad';
                $why = implode(' · ', $whyParts);
            }

            if ($status === 'ok') {
                $totalApplicable++;
                $totalHealthy++;
            } elseif ($status === 'bad') {
                $totalApplicable++;
                $adviceList[] = $advice;
            }

            $results[] = [
                'indicator_id' => $ind->id,
                'code' => $ind->code,
                'name' => $ind->name,
                'status' => $status,
                'is_applicable' => ($status !== 'na'),
                'is_healthy' => ($status === 'ok'),
                'why' => $why,
                'advice' => $advice,
            ];
        }

        $calcMethod = $config?->calculation_method ?? 'ALL_OR_NOTHING';
        if ($calcMethod === 'ALL_OR_NOTHING') {
            $isOverallHealthy = ($totalApplicable > 0 && $totalHealthy === $totalApplicable && !$hasPendingOverall);
            $iksScore = $isOverallHealthy ? 1.0 : 0.0;
        } else {
            $iksScore = $totalApplicable > 0 ? ($totalHealthy / $totalApplicable) : 0.0;
            $isOverallHealthy = ($iksScore >= 0.8 && !$hasPendingOverall);
        }

        $statusLabel = $hasPendingOverall ? 'Belum lengkap' : ($isOverallHealthy ? 'SEHAT' : 'TIDAK SEHAT');

        return [
            'status' => $statusLabel,
            'is_healthy' => $isOverallHealthy,
            'has_pending' => $hasPendingOverall,
            'iks_score' => round($iksScore, 4),
            'applicable_count' => $totalApplicable,
            'healthy_count' => $totalHealthy,
            'indicators' => $results,
            'advice_list' => array_values(array_unique(array_filter($adviceList))),
        ];
    }
}
