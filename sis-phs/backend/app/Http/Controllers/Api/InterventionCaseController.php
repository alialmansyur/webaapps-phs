<?php

namespace App\Http\Controllers\Api;

use App\Helpers\CacheBooster;
use App\Http\Controllers\Controller;
use App\Models\InterventionCase;
use App\Models\InterventionCaseEvent;
use App\Models\InterventionVisit;
use App\Models\IndicatorRule;
use App\Models\Question;
use App\Models\QuestionDependency;
use App\Models\Survey;
use App\Models\SurveyAnswer;
use App\Models\YearlyQuestionItem;
use App\Services\DynamicScoringEngineService;
use App\Services\InterventionCaseSyncService;
use App\Services\SurveyBranchingEvaluator;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class InterventionCaseController extends Controller
{
    /**
     * List cases for kader inbox with tabs.
     */
    public function index(Request $request)
    {
        $user = $request->user();
        $tab = $request->input('tab', 'perlu_tindakan');
        $search = $request->input('search');
        $indicatorId = $request->input('indicatorId');
        $perPage = (int) $request->input('perPage', 10);

        $query = InterventionCase::with([
            'respondent.household.village.district',
            'indicator',
            'latestSurvey',
            'visits' => fn($q) => $q->latest('visited_at'),
        ]);

        // Scoping: kader only sees own assigned cases; admin sees all
        if ($user->hasRole('kader') && !$user->hasRole('admin')) {
            $query->where('assigned_kader_id', $user->id);
        }

        // Tab filters
        switch ($tab) {
            case 'terjadwal':
                $query->where('status', 'SCHEDULED');
                break;
            case 'perlu_penilaian_ulang':
                $query->where('status', 'AWAITING_REASSESSMENT');
                break;
            case 'riwayat':
                $query->whereIn('status', ['RESOLVED', 'CORRECTED', 'NOT_APPLICABLE', 'CANCELLED']);
                break;
            case 'perlu_tindakan':
            default:
                $query->whereIn('status', ['OPEN', 'IN_PROGRESS']);
                break;
        }

        if ($indicatorId) {
            $query->where('indicator_id', $indicatorId);
        }

        if ($search) {
            $query->where(function ($q) use ($search) {
                $q->whereHas('respondent', function ($q2) use ($search) {
                    $q2->where('name', 'like', "%{$search}%")
                       ->orWhere('nik', 'like', "%{$search}%")
                       ->orWhereHas('household', function ($q3) use ($search) {
                           $q3->where('no_kk', 'like', "%{$search}%")
                              ->orWhere('head_of_family_name', 'like', "%{$search}%");
                       });
                })->orWhereHas('indicator', function ($q2) use ($search) {
                    $q2->where('name', 'like', "%{$search}%");
                });
            });
        }

        $paginator = $query->orderBy('opened_at', 'desc')->paginate($perPage);

        $items = collect($paginator->items())->map(function ($case) {
            $latestVisit = $case->visits->first();
            return [
                'id' => $case->id,
                'survey_id' => $case->latest_survey_id,
                'latest_survey_id' => $case->latest_survey_id,
                'respondent_id' => $case->respondent_id,
                'respondentId' => $case->respondent_id,
                'respondent_name' => $case->respondent?->name ?? '-',
                'respondentName' => $case->respondent?->name ?? '-',
                'respondent_nik' => $case->respondent?->nik ?? '-',
                'respondentNik' => $case->respondent?->nik ?? '-',
                'household_no' => $case->respondent?->household?->no_kk ?? '-',
                'householdNo' => $case->respondent?->household?->no_kk ?? '-',
                'village_name' => $case->respondent?->household?->village?->name ?? '-',
                'villageName' => $case->respondent?->household?->village?->name ?? '-',
                'address' => $case->respondent?->household?->address ?? '-',
                'indicator_id' => $case->indicator_id,
                'indicatorId' => $case->indicator_id,
                'indicator_name' => $case->indicator?->name ?? 'Indikator ' . $case->indicator_id,
                'indicatorName' => $case->indicator?->name ?? 'Indikator ' . $case->indicator_id,
                'status' => $case->status,
                'is_overdue' => $case->is_overdue,
                'isOverdue' => $case->is_overdue,
                'priority' => $case->priority,
                'scheduled_at' => $case->scheduled_at,
                'scheduledAt' => $case->scheduled_at,
                'next_visit_at' => $case->next_visit_at,
                'nextVisitAt' => $case->next_visit_at,
                'last_visit_at' => $case->last_visit_at,
                'lastVisitAt' => $case->last_visit_at,
                'opened_at' => $case->opened_at,
                'openedAt' => $case->opened_at,
                'closed_at' => $case->closed_at,
                'closed_reason' => $case->closed_reason,
                'respondent' => $case->respondent ? [
                    'id' => $case->respondent->id,
                    'name' => $case->respondent->name,
                    'nik' => $case->respondent->nik,
                    'household' => $case->respondent->household ? [
                        'id' => $case->respondent->household->id,
                        'no_kk' => $case->respondent->household->no_kk,
                        'head_of_family_name' => $case->respondent->household->head_of_family_name,
                        'address' => $case->respondent->household->address,
                        'rt' => $case->respondent->household->rt,
                        'rw' => $case->respondent->household->rw,
                        'village' => $case->respondent->household->village ? [
                            'id' => $case->respondent->household->village->id,
                            'name' => $case->respondent->household->village->name,
                            'district' => $case->respondent->household->village->district ? [
                                'id' => $case->respondent->household->village->district->id,
                                'name' => $case->respondent->household->village->district->name,
                            ] : null,
                        ] : null,
                    ] : null,
                ] : null,
                'indicator' => $case->indicator ? [
                    'id' => $case->indicator->id,
                    'name' => $case->indicator->name,
                    'code' => $case->indicator->code,
                    'short_name' => $case->indicator->short_name,
                ] : null,
                'assigned_kader' => $case->assignedKader ? [
                    'id' => $case->assignedKader->id,
                    'name' => $case->assignedKader->full_name ?? $case->assignedKader->name,
                    'full_name' => $case->assignedKader->full_name ?? $case->assignedKader->name,
                ] : null,
                'latestVisit' => $latestVisit ? [
                    'visited_at' => $latestVisit->visited_at,
                    'activity_type' => $latestVisit->activity_type,
                    'result_notes' => $latestVisit->result_notes,
                ] : null,
            ];
        });

        // Tab counts for quick navigation
        $baseCountQuery = InterventionCase::query();
        if ($user->hasRole('kader') && !$user->hasRole('admin')) {
            $baseCountQuery->where('assigned_kader_id', $user->id);
        }

        $counts = [
            'perlu_tindakan' => (clone $baseCountQuery)->whereIn('status', ['OPEN', 'IN_PROGRESS'])->count(),
            'terjadwal' => (clone $baseCountQuery)->where('status', 'SCHEDULED')->count(),
            'perlu_penilaian_ulang' => (clone $baseCountQuery)->where('status', 'AWAITING_REASSESSMENT')->count(),
            'riwayat' => (clone $baseCountQuery)->whereIn('status', ['RESOLVED', 'CORRECTED', 'NOT_APPLICABLE', 'CANCELLED'])->count(),
        ];

        return response()->json([
            'data' => $items,
            'counts' => $counts,
            'meta' => [
                'page' => $paginator->currentPage(),
                'perPage' => $paginator->perPage(),
                'total' => $paginator->total(),
                'totalPages' => $paginator->lastPage(),
            ],
        ]);
    }

    /**
     * Show single case detail.
     */
    public function show(Request $request, $caseId)
    {
        $user = $request->user();
        $case = InterventionCase::with([
            'respondent.household.village.district',
            'indicator',
            'sourceSurvey',
            'latestSurvey.summary',
            'resolvedBySurvey',
            'assignedKader',
            'visits.kader',
            'events.actor',
        ])->findOrFail($caseId);

        if ($user->hasRole('kader') && !$user->hasRole('admin') && (int) $case->assigned_kader_id !== (int) $user->id) {
            return response()->json(['message' => 'Anda tidak memiliki akses ke kasus ini.'], 403);
        }

        return response()->json([
            'data' => [
                'id' => $case->id,
                'respondent' => [
                    'id' => $case->respondent_id,
                    'name' => $case->respondent?->name,
                    'nik' => $case->respondent?->nik,
                    'no_kk' => $case->respondent?->household?->no_kk,
                    'head_of_family' => $case->respondent?->household?->head_of_family_name,
                    'village' => $case->respondent?->household?->village?->name,
                    'district' => $case->respondent?->household?->village?->district?->name,
                    'address' => $case->respondent?->household?->address,
                ],
                'indicator' => [
                    'id' => $case->indicator_id,
                    'name' => $case->indicator?->name,
                    'code' => $case->indicator?->code,
                ],
                'status' => $case->status,
                'priority' => $case->priority,
                'isOverdue' => $case->is_overdue,
                'scheduledAt' => $case->scheduled_at,
                'nextVisitAt' => $case->next_visit_at,
                'lastVisitAt' => $case->last_visit_at,
                'openedAt' => $case->opened_at,
                'closedAt' => $case->closed_at,
                'closedReason' => $case->closed_reason,
                'assignedKader' => $case->assignedKader ? [
                    'id' => $case->assignedKader->id,
                    'name' => $case->assignedKader->full_name ?? $case->assignedKader->name,
                ] : null,
                'visits' => $case->visits->map(fn($v) => [
                    'id' => $v->id,
                    'visited_at' => $v->visited_at,
                    'activity_type' => $v->activity_type,
                    'topic' => $v->topic,
                    'result_notes' => $v->result_notes,
                    'follow_up_plan' => $v->follow_up_plan,
                    'next_visit_at' => $v->next_visit_at,
                    'marks_done' => $v->marks_done,
                    'kader_name' => $v->kader?->full_name ?? $v->kader?->name,
                ]),
                'events' => $case->events->map(fn($e) => [
                    'id' => $e->id,
                    'event' => $e->event,
                    'from_status' => $e->from_status,
                    'to_status' => $e->to_status,
                    'actor_name' => $e->actor?->full_name ?? $e->actor?->name ?? 'Sistem',
                    'created_at' => $e->created_at,
                    'metadata' => $e->metadata,
                ]),
            ],
        ]);
    }

    /**
     * Schedule a visit.
     */
    public function schedule(Request $request, $caseId)
    {
        $request->validate([
            'scheduled_at' => 'required|date',
        ]);

        $user = $request->user();
        $case = InterventionCase::findOrFail($caseId);

        if ($user->hasRole('kader') && !$user->hasRole('admin') && (int) $case->assigned_kader_id !== (int) $user->id) {
            return response()->json(['message' => 'Anda tidak berwenang menjadwalkan kasus ini.'], 403);
        }

        if (in_array($case->status, ['RESOLVED', 'CORRECTED', 'NOT_APPLICABLE', 'CANCELLED'], true)) {
            return response()->json(['message' => 'Kasus yang sudah tertutup tidak dapat dijadwalkan.'], 422);
        }

        $fromStatus = $case->status;
        $case->update([
            'status' => 'SCHEDULED',
            'scheduled_at' => $request->scheduled_at,
        ]);

        InterventionCaseEvent::create([
            'case_id' => $case->id,
            'actor_user_id' => $user->id,
            'event' => 'SCHEDULED',
            'from_status' => $fromStatus,
            'to_status' => 'SCHEDULED',
            'metadata' => ['scheduled_at' => $request->scheduled_at],
        ]);

        if ($case->assigned_kader_id) {
            try {
                CacheBooster::refreshVersion("dashboard_kader_{$case->assigned_kader_id}");
            } catch (\Throwable $e) {}
        }

        return response()->json([
            'message' => 'Jadwal kunjungan berhasil disimpan',
            'case' => $case,
        ]);
    }

    /**
     * Record an intervention visit.
     */
    public function recordVisit(Request $request, $caseId)
    {
        $request->validate([
            'visited_at' => 'required|date',
            'activity_type' => 'required|in:EDUKASI,RUJUKAN,PEMERIKSAAN,LAINNYA',
            'topic' => 'nullable|string',
            'result_notes' => 'required|string|min:5',
            'follow_up_plan' => 'nullable|string',
            'next_visit_at' => 'nullable|date',
            'marks_done' => 'boolean',
        ]);

        $user = $request->user();
        $case = InterventionCase::findOrFail($caseId);

        if ($user->hasRole('kader') && !$user->hasRole('admin') && (int) $case->assigned_kader_id !== (int) $user->id) {
            return response()->json(['message' => 'Anda tidak berwenang mencatat kunjungan pada kasus ini.'], 403);
        }

        if (in_array($case->status, ['RESOLVED', 'CORRECTED', 'NOT_APPLICABLE', 'CANCELLED'], true)) {
            return response()->json(['message' => 'Kasus yang sudah tertutup tidak dapat dicatat kunjungan baru.'], 422);
        }

        $marksDone = (bool) $request->input('marks_done', false);
        $nextVisitAt = $request->input('next_visit_at');
        $fromStatus = $case->status;

        $visit = InterventionVisit::create([
            'case_id' => $case->id,
            'kader_id' => $user->id,
            'visited_at' => $request->visited_at,
            'activity_type' => $request->activity_type,
            'topic' => $request->topic,
            'result_notes' => $request->result_notes,
            'follow_up_plan' => $request->follow_up_plan,
            'next_visit_at' => $nextVisitAt,
            'marks_done' => $marksDone,
        ]);

        if ($marksDone) {
            $toStatus = 'AWAITING_REASSESSMENT';
            $eventCode = 'MARKED_DONE';
            $case->update([
                'status' => $toStatus,
                'last_visit_at' => $request->visited_at,
                'next_visit_at' => null,
            ]);
        } elseif ($nextVisitAt) {
            $toStatus = 'SCHEDULED';
            $eventCode = 'VISIT_RECORDED';
            $case->update([
                'status' => $toStatus,
                'last_visit_at' => $request->visited_at,
                'next_visit_at' => $nextVisitAt,
            ]);
        } else {
            $toStatus = 'IN_PROGRESS';
            $eventCode = 'VISIT_RECORDED';
            $case->update([
                'status' => $toStatus,
                'last_visit_at' => $request->visited_at,
            ]);
        }

        InterventionCaseEvent::create([
            'case_id' => $case->id,
            'actor_user_id' => $user->id,
            'event' => $eventCode,
            'from_status' => $fromStatus,
            'to_status' => $toStatus,
            'metadata' => [
                'activity_type' => $request->activity_type,
                'marks_done' => $marksDone,
            ],
        ]);

        if ($case->assigned_kader_id) {
            try {
                CacheBooster::refreshVersion("dashboard_kader_{$case->assigned_kader_id}");
            } catch (\Throwable $e) {}
        }

        return response()->json([
            'message' => 'Kunjungan intervensi berhasil dicatat',
            'case' => $case,
            'visit' => $visit,
        ]);
    }

    /**
     * Get questions & options for reassessment of this case's indicator.
     */
    public function reassessForm(Request $request, $caseId)
    {
        $case = InterventionCase::with(['latestSurvey.answers', 'indicator', 'period'])->findOrFail($caseId);
        $parentSurvey = $case->latestSurvey;

        if (!$parentSurvey) {
            return response()->json(['message' => 'Survei induk tidak ditemukan.'], 404);
        }

        // Get indicator rules for this indicator in this period
        $config = DB::table('mstr_scoring_configs')
            ->where('period_id', $case->period_id)
            ->where('is_published', true)
            ->first();

        if (!$config) {
            $config = DB::table('mstr_scoring_configs')->where('period_id', $case->period_id)->first();
        }

        $rules = DB::table('mstr_indicator_rules')
            ->where('scoring_config_id', $config?->id)
            ->where('indicator_id', $case->indicator_id)
            ->get();

        $ruleQuestionIds = $rules->pluck('question_id')->unique()->all();

        // Get yearly question items for these questions
        $directItems = YearlyQuestionItem::with(['question.options', 'dependencies'])
            ->where('yearly_questionnaire_id', $parentSurvey->yearly_questionnaire_id)
            ->whereIn('question_id', $ruleQuestionIds)
            ->get();

        $itemIds = $directItems->pluck('id')->all();

        // Find dependent sub-question items
        $dependentDeps = QuestionDependency::whereIn('depends_on_item_id', $itemIds)->get();
        $subItemIds = $dependentDeps->pluck('question_item_id')->all();

        $allItemIds = array_unique(array_merge($itemIds, $subItemIds));

        $items = YearlyQuestionItem::with([
            'question.options' => fn($q) => $q->orderBy('sort_order'),
            'dependencies.dependsOnItem.question',
        ])
        ->whereIn('id', $allItemIds)
        ->whereHas('question', fn($q) => $q->where('is_active', true))
        ->orderBy('sort_order')
        ->get();

        // Existing answers from latest survey
        $existingAnswers = [];
        foreach ($parentSurvey->answers as $ans) {
            $existingAnswers[$ans->yearly_question_item_id] = $ans->answer_text;
        }

        $formatted = $items->map(function ($item) use ($existingAnswers) {
            $q = $item->question;
            return [
                'id' => $item->id,
                'question_id' => $q->id,
                'code' => $q->code,
                'text' => $q->question_text,
                'help_text' => $q->help_text,
                'input_type' => $q->input_type,
                'current_answer' => $existingAnswers[$item->id] ?? null,
                'options' => $q->options->map(fn($opt) => [
                    'id' => $opt->id,
                    'label' => $opt->label,
                    'value' => $opt->value,
                ]),
                'dependencies' => $item->dependencies->map(fn($dep) => [
                    'id' => $dep->id,
                    'depends_on_item_id' => $dep->depends_on_item_id,
                    'operator' => $dep->operator,
                    'trigger_values' => $dep->trigger_values,
                    'action' => $dep->action,
                    'logic_group' => $dep->logic_group,
                ]),
            ];
        });

        return response()->json([
            'case_id' => $case->id,
            'indicator' => [
                'id' => $case->indicator_id,
                'name' => $case->indicator?->name,
            ],
            'respondent' => [
                'id' => $case->respondent_id,
                'name' => $case->respondent?->name,
                'age' => $parentSurvey->age_at_survey,
            ],
            'questions' => $formatted,
        ]);
    }

    /**
     * Submit reassessment for this case.
     */
    public function reassess(Request $request, $caseId)
    {
        $request->validate([
            'responses' => 'required|array',
            'responses.*.question_item_id' => 'required|numeric',
            'responses.*.answer' => 'required|string',
        ]);

        $user = $request->user();
        $case = InterventionCase::with(['respondent', 'latestSurvey.answers'])->findOrFail($caseId);

        if ($user->hasRole('kader') && !$user->hasRole('admin') && (int) $case->assigned_kader_id !== (int) $user->id) {
            return response()->json(['message' => 'Anda tidak berwenang melakukan penilaian ulang pada kasus ini.'], 403);
        }

        if (in_array($case->status, ['RESOLVED', 'CORRECTED', 'NOT_APPLICABLE', 'CANCELLED'], true)) {
            return response()->json(['message' => 'Kasus sudah selesai atau tidak aktif.'], 422);
        }

        $parentSurvey = $case->latestSurvey;
        if (!$parentSurvey) {
            return response()->json(['message' => 'Survei acuan tidak ditemukan.'], 404);
        }

        DB::beginTransaction();
        try {
            // 1. Create new REASSESSMENT Survey
            $newSurvey = Survey::create([
                'id' => Str::uuid(),
                'yearly_questionnaire_id' => $parentSurvey->yearly_questionnaire_id,
                'period_id' => $parentSurvey->period_id,
                'surveyor_user_id' => $user->id,
                'respondent_id' => $parentSurvey->respondent_id,
                'age_at_survey' => $parentSurvey->age_at_survey, // Fixed to parent survey age per Q-D3
                'status' => 'SUBMITTED',
                'survey_type' => 'REASSESSMENT',
                'parent_survey_id' => $parentSurvey->id,
                'intervention_case_id' => $case->id,
                'submitted_at' => now(),
            ]);

            // 2. Build merged answers: copy all parent survey answers, overwrite with re-assessment answers
            $newAnswersByItemId = [];
            foreach ($request->responses as $r) {
                $newAnswersByItemId[(int) $r['question_item_id']] = trim((string) $r['answer']);
            }

            // Copy parent answers where item not reassessed
            foreach ($parentSurvey->answers as $oldAns) {
                if (!isset($newAnswersByItemId[$oldAns->yearly_question_item_id])) {
                    SurveyAnswer::create([
                        'survey_id' => $newSurvey->id,
                        'yearly_question_item_id' => $oldAns->yearly_question_item_id,
                        'answer_text' => $oldAns->answer_text,
                        'answer_option_id' => $oldAns->answer_option_id,
                    ]);
                }
            }

            // Insert new reassessment answers with validated option_id
            foreach ($newAnswersByItemId as $itemId => $answerText) {
                $item = YearlyQuestionItem::with('question.options')->find($itemId);
                if (!$item) continue;

                $optionId = null;
                if ($item->question && $item->question->options) {
                    $matchedOpt = $item->question->options->first(function ($opt) use ($answerText) {
                        return strtoupper(trim((string) $opt->value)) === strtoupper(trim($answerText))
                            || (string) $opt->id === (string) $answerText;
                    });
                    if ($matchedOpt) {
                        $optionId = $matchedOpt->id;
                        $answerText = $matchedOpt->value;
                    }
                }

                SurveyAnswer::create([
                    'survey_id' => $newSurvey->id,
                    'yearly_question_item_id' => $itemId,
                    'answer_text' => $answerText,
                    'answer_option_id' => $optionId,
                ]);
            }

            // 3. Evaluate dynamic scoring for reassessment survey
            DynamicScoringEngineService::evaluateAndPersist($newSurvey->id);

            // 4. Guard check (Q-D1 / §5.4):
            // Check that no *other* indicator changed healthy status compared to parent survey
            $parentIndicators = DB::table('summary_survey_indicators')
                ->where('survey_id', $parentSurvey->id)
                ->where('indicator_id', '!=', $case->indicator_id)
                ->pluck('is_healthy', 'indicator_id');

            $newIndicators = DB::table('summary_survey_indicators')
                ->where('survey_id', $newSurvey->id)
                ->where('indicator_id', '!=', $case->indicator_id)
                ->pluck('is_healthy', 'indicator_id');

            foreach ($parentIndicators as $otherIndId => $oldHealthy) {
                if (isset($newIndicators[$otherIndId]) && $newIndicators[$otherIndId] !== $oldHealthy) {
                    throw new \Exception("Konflik matriks skoring: Penilaian ulang indikator ini mempengaruhi status indikator lain (#{$otherIndId}). Penilaian ulang dibatalkan.");
                }
            }

            // 5. Sync intervention cases from new survey
            InterventionCaseSyncService::syncFromSurvey($newSurvey->id, $user->id, 'REASSESSMENT');

            DB::commit();

            $case->refresh();

            return response()->json([
                'message' => 'Penilaian ulang berhasil disimpan',
                'survey_id' => $newSurvey->id,
                'case_status' => $case->status,
                'is_resolved' => ($case->status === 'RESOLVED'),
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'message' => 'Gagal menyimpan penilaian ulang: ' . $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Get default educational text for an indicator.
     */
    public static function getDefaultEducation(?string $code, ?string $name): string
    {
        return match ($code) {
            'IND_TEKANAN_DARAH' => 'Edukasi pentingnya cek tekanan darah minimal 1x setahun untuk deteksi dini dan kontrol hipertensi.',
            'IND_GULA_DARAH' => 'Edukasi pentingnya cek gula darah minimal 1x setahun untuk deteksi dini diabetes melitus.',
            'IND_AKTIVITAS_FISIK' => 'Edukasi pentingnya melakukan aktivitas fisik (olahraga) minimal 150 menit per minggu secara terus menerus.',
            'IND_CUCI_TANGAN' => 'Edukasi cuci tangan pakai sabun dan air mengalir atau hand sanitizer pada waktu-waktu penting pencegahan penyakit.',
            'IND_BUAH_SAYUR' => 'Edukasi pentingnya konsumsi buah dan sayur minimal 3 porsi setiap hari (komposisi 2 porsi sayur + 1 porsi buah).',
            'IND_MEROKOK' => 'Edukasi bahaya asap rokok bagi keluarga serta konseling berhenti merokok.',
            default => 'Edukasi dan penyuluhan pentingnya ' . strtolower($name ?: 'perilaku hidup sehat') . ' bagi kesehatan keluarga.',
        };
    }

    /**
     * Get table-based modal data for intervention (Kategori Soal | Edukasi | Tanggal | Centang).
     */
    public function tableData(Request $request, $caseId)
    {
        $user = $request->user();
        $case = InterventionCase::with([
            'respondent.household.village.district',
            'indicator',
            'latestSurvey.answers',
        ])->findOrFail($caseId);

        if ($user->hasRole('kader') && !$user->hasRole('admin') && (int) $case->assigned_kader_id !== (int) $user->id) {
            return response()->json(['message' => 'Anda tidak memiliki akses ke kasus ini.'], 403);
        }

        $survey = $case->latestSurvey;
        if (!$survey) {
            return response()->json(['message' => 'Survei acuan tidak ditemukan.'], 404);
        }

        // Scoring configuration
        $config = DB::table('mstr_scoring_configs')
            ->where('period_id', $case->period_id)
            ->where('is_published', true)
            ->first() ?: DB::table('mstr_scoring_configs')->where('period_id', $case->period_id)->first();

        // Get indicator summaries for this survey
        $summaries = DB::table('summary_survey_indicators')
            ->where('survey_id', $survey->id)
            ->get()
            ->keyBy('indicator_id');

        // All active indicators
        $indicators = DB::table('mstr_indicators')->where('is_active', true)->orderBy('id')->get();

        // Rules grouped by indicator
        $rules = DB::table('mstr_indicator_rules')
            ->where('scoring_config_id', $config?->id)
            ->get()
            ->groupBy('indicator_id');

        // Active / existing cases for this respondent in this period
        $activeCases = InterventionCase::where('respondent_id', $case->respondent_id)
            ->where('period_id', $case->period_id)
            ->get()
            ->keyBy('indicator_id');

        $items = [];
        $today = now()->format('Y-m-d');

        foreach ($indicators as $ind) {
            $indId = (int) $ind->id;
            $sum = $summaries->get($indId);
            $indRules = $rules->get($indId);
            $mainRule = $indRules?->first();

            $q = $mainRule ? DB::table('mstr_questions')->where('id', $mainRule->question_id)->first() : null;
            $caseForInd = $activeCases->get($indId);

            $isApplicable = $sum ? ((int) $sum->is_applicable === 1) : false;
            $isHealthy = $sum ? ((int) $sum->is_healthy === 1) : false;
            $isCurrentCase = ($indId === (int) $case->indicator_id);

            // Include if current case indicator, OR unhealthy, OR has open/active case
            $hasActiveCase = $caseForInd && in_array($caseForInd->status, ['OPEN', 'SCHEDULED', 'IN_PROGRESS', 'AWAITING_REASSESSMENT'], true);
            $isUnhealthy = $isApplicable && !$isHealthy;

            if ($isCurrentCase || $isUnhealthy || $hasActiveCase || ($caseForInd && $caseForInd->status === 'RESOLVED')) {
                $isResolved = ($caseForInd && in_array($caseForInd->status, ['RESOLVED', 'CORRECTED'], true)) || ($isApplicable && $isHealthy);

                $items[] = [
                    'case_id' => $caseForInd?->id ?? $case->id,
                    'indicator_id' => $indId,
                    'indicator_code' => $ind->code,
                    'category_name' => $ind->short_name ?: $ind->name,
                    'indicator_name' => $ind->name,
                    'question_code' => $q?->code ?? '-',
                    'question_text' => $q?->question_text ?? '-',
                    'education_action' => self::getDefaultEducation($ind->code, $ind->name),
                    'date' => $today,
                    'is_healthy' => $isHealthy,
                    'is_resolved' => $isResolved,
                    'checked' => $isResolved,
                    'status' => $caseForInd?->status ?? ($isHealthy ? 'RESOLVED' : 'OPEN'),
                ];
            }
        }

        // Sort items so that unhealthy/unresolved items come first
        usort($items, function ($a, $b) {
            if ($a['is_resolved'] === $b['is_resolved']) {
                return $a['indicator_id'] <=> $b['indicator_id'];
            }
            return $a['is_resolved'] ? 1 : -1;
        });

        $caseIds = $activeCases->pluck('id')->push($case->id)->unique()->filter()->values();
        $logs = DB::table('trx_intervention_visits')
            ->leftJoin('users', 'users.id', '=', 'trx_intervention_visits.kader_id')
            ->whereIn('trx_intervention_visits.case_id', $caseIds)
            ->orderBy('trx_intervention_visits.visited_at', 'desc')
            ->select(
                'trx_intervention_visits.id',
                'trx_intervention_visits.case_id',
                'trx_intervention_visits.visited_at',
                'trx_intervention_visits.activity_type',
                'trx_intervention_visits.topic',
                'trx_intervention_visits.result_notes',
                'trx_intervention_visits.created_at',
                'users.name as actor_name'
            )
            ->get();

        return response()->json([
            'case_id' => $case->id,
            'respondent' => [
                'id' => $case->respondent_id,
                'name' => $case->respondent?->name,
                'nik' => $case->respondent?->nik,
                'no_kk' => $case->respondent?->household?->no_kk,
                'head_of_family' => $case->respondent?->household?->head_of_family_name,
                'address' => $case->respondent?->household?->address,
                'village' => $case->respondent?->household?->village?->name,
                'district' => $case->respondent?->household?->village?->district?->name,
                'rt' => $case->respondent?->household?->rt,
                'rw' => $case->respondent?->household?->rw,
                'age' => $survey->age_at_survey,
                'gender' => $case->respondent?->gender,
            ],
            'survey' => [
                'id' => $survey->id,
                'period_id' => $survey->period_id,
                'submitted_at' => $survey->submitted_at,
            ],
            'items' => $items,
            'logs' => $logs,
        ]);
    }

    /**
     * Quick resolve intervention directly from table modal.
     * When checked: automatically updates survey answer to matrix passing value,
     * recalculates dynamic scoring & IKS, and marks intervention case as RESOLVED.
     */
    public function quickResolve(Request $request, $caseId)
    {
        $request->validate([
            'items' => 'required|array|min:1',
            'items.*.indicator_id' => 'required|integer',
            'items.*.checked' => 'required|boolean',
            'items.*.date' => 'nullable|string',
            'items.*.action_taken' => 'nullable|string',
            'general_notes' => 'nullable|string',
        ]);

        $user = $request->user();
        $case = InterventionCase::with(['latestSurvey.answers', 'respondent'])->findOrFail($caseId);

        if ($user->hasRole('kader') && !$user->hasRole('admin') && (int) $case->assigned_kader_id !== (int) $user->id) {
            return response()->json(['message' => 'Anda tidak berwenang melakukan intervensi pada kasus ini.'], 403);
        }

        $survey = $case->latestSurvey;
        if (!$survey) {
            return response()->json(['message' => 'Survei acuan tidak ditemukan.'], 404);
        }

        $config = DB::table('mstr_scoring_configs')
            ->where('period_id', $case->period_id)
            ->where('is_published', true)
            ->first() ?: DB::table('mstr_scoring_configs')->where('period_id', $case->period_id)->first();

        DB::beginTransaction();
        try {
            $resolvedCount = 0;

            foreach ($request->items as $item) {
                if (empty($item['checked'])) {
                    continue;
                }

                $indicatorId = (int) $item['indicator_id'];
                $indicator = DB::table('mstr_indicators')->find($indicatorId);
                $visitDate = !empty($item['date']) ? $item['date'] : now()->format('Y-m-d');
                $actionTaken = !empty($item['action_taken'])
                    ? trim($item['action_taken'])
                    : self::getDefaultEducation($indicator?->code, $indicator?->name);

                // 1. Get rules for this indicator
                $rules = DB::table('mstr_indicator_rules')
                    ->where('scoring_config_id', $config?->id)
                    ->where('indicator_id', $indicatorId)
                    ->get();

                foreach ($rules as $rule) {
                    $questionId = $rule->question_id;
                    $passingValues = json_decode($rule->passing_values, true) ?: ['Y'];
                    $healthyVal = $passingValues[0] ?? 'Y';

                    // Find option with passing healthy value
                    $option = DB::table('mstr_question_options')
                        ->where('question_id', $questionId)
                        ->where('value', $healthyVal)
                        ->orderBy('sort_order')
                        ->first();

                    // Find yearly question item in this questionnaire
                    $yqi = DB::table('mstr_yearly_question_items')
                        ->where('yearly_questionnaire_id', $survey->yearly_questionnaire_id)
                        ->where('question_id', $questionId)
                        ->first();

                    if ($yqi) {
                        SurveyAnswer::updateOrCreate(
                            [
                                'survey_id' => $survey->id,
                                'yearly_question_item_id' => $yqi->id,
                            ],
                            [
                                'answer_text' => $healthyVal,
                                'answer_option_id' => $option?->id,
                            ]
                        );
                    }
                }

                // 2. Find and resolve the InterventionCase
                $targetCase = InterventionCase::where('respondent_id', $case->respondent_id)
                    ->where('period_id', $case->period_id)
                    ->where('indicator_id', $indicatorId)
                    ->whereIn('status', ['OPEN', 'SCHEDULED', 'IN_PROGRESS', 'AWAITING_REASSESSMENT'])
                    ->first();

                if (!$targetCase && (int) $case->indicator_id === $indicatorId) {
                    $targetCase = $case;
                }

                if ($targetCase) {
                    $fromStatus = $targetCase->status;
                    $targetCase->update([
                        'status' => 'RESOLVED',
                        'resolved_by_survey_id' => $survey->id,
                        'closed_at' => now(),
                        'closed_reason' => 'Intervensi edukasi selesai dan isian survei telah disesuaikan menjadi sehat sesuai matriks.',
                        'last_visit_at' => $visitDate,
                        'open_key' => null,
                    ]);

                    // Record visit
                    InterventionVisit::create([
                        'case_id' => $targetCase->id,
                        'kader_id' => $user->id,
                        'visited_at' => $visitDate . ' ' . now()->format('H:i:s'),
                        'activity_type' => 'EDUKASI',
                        'topic' => 'Edukasi ' . ($indicator?->name ?? 'Indikator'),
                        'result_notes' => $actionTaken,
                        'marks_done' => true,
                    ]);

                    // Record event
                    InterventionCaseEvent::create([
                        'case_id' => $targetCase->id,
                        'actor_user_id' => $user->id,
                        'event' => 'RESOLVED_BY_INTERVENTION',
                        'from_status' => $fromStatus,
                        'to_status' => 'RESOLVED',
                        'survey_id' => $survey->id,
                        'metadata' => [
                            'action_taken' => $actionTaken,
                            'date' => $visitDate,
                            'notes' => $request->input('general_notes'),
                        ],
                    ]);

                    $resolvedCount++;
                }
            }

            // 3. Recalculate dynamic scoring & IKS
            DynamicScoringEngineService::evaluateAndPersist($survey->id);

            DB::commit();

            // Refresh cache
            try {
                if ($case->assigned_kader_id) {
                    \App\Helpers\CacheBooster::refreshVersion("dashboard_kader_{$case->assigned_kader_id}");
                }
                \App\Helpers\CacheBooster::refreshVersion('dashboard_admin');
            } catch (\Throwable $e) {}

            return response()->json([
                'success' => true,
                'message' => 'Intervensi edukasi berhasil disimpan. Isian survei dan status indikator sasaran otomatis diperbarui menjadi SEHAT sesuai matriks.',
                'resolved_count' => $resolvedCount,
                'survey_id' => $survey->id,
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'message' => 'Gagal menyimpan intervensi: ' . $e->getMessage(),
            ], 500);
        }
    }
}
