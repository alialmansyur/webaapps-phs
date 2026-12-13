<?php

namespace App\Http\Controllers\Kader;

use App\Http\Controllers\Controller;
use App\Models\Household;
use App\Models\InterventionCase;
use App\Models\Period;
use App\Models\Respondent;
use App\Models\Survey;
use App\Models\SurveyAnswer;
use App\Models\SurveyRevision;
use App\Models\YearlyQuestionItem;
use App\Models\YearlyQuestionnaire;
use App\Services\DynamicScoringEngineService;
use App\Services\InterventionCaseSyncService;
use App\Services\SurveyBranchingEvaluator;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class SurveyController extends Controller
{
    public function checkNik(Request $request)
    {
        $request->validate([
            'nik' => 'required|string',
        ]);

        $respondent = Respondent::where('nik', $request->nik)->first();
        if (!$respondent) {
            return response()->json(['exists' => false]);
        }

        $activePeriod = Period::where('is_active', true)->orderByDesc('year')->orderByDesc('id')->first();
        $query = Survey::where('respondent_id', $respondent->id)
            ->whereNotIn('status', ['DRAFT', 'VOID']);

        if ($activePeriod) {
            $query->where('period_id', $activePeriod->id);
        } else {
            $query->whereYear('submitted_at', now()->year);
        }

        $existingSurvey = $query->with(['surveyor:id,name,full_name', 'period:id,name,year'])->latest('submitted_at')->first();

        return response()->json([
            'exists' => (bool) $existingSurvey,
            'message' => $existingSurvey ? 'Responden dengan NIK ini sudah memiliki survei pada periode aktif saat ini.' : null,
            'survey_id' => $existingSurvey?->id,
            'surveyor_id' => $existingSurvey?->surveyor_user_id,
            'surveyor_name' => $existingSurvey?->surveyor?->full_name ?: $existingSurvey?->surveyor?->name,
            'submitted_at' => $existingSurvey?->submitted_at ? $existingSurvey->submitted_at->format('d/m/Y H:i') : null,
            'period_name' => $existingSurvey?->period?->name,
            'respondent_name' => $respondent->name,
            'birth_date' => $respondent->birth_date ? $respondent->birth_date->format('Y-m-d') : null,
        ]);
    }

    public function questions()
    {
        $activePeriod = Period::where('is_active', true)->orderByDesc('year')->orderByDesc('id')->first();

        if (!$activePeriod) {
            $questionnaire = YearlyQuestionnaire::with('sections')->latest()->first();
        } else {
            $questionnaire = YearlyQuestionnaire::with('sections')->where('period_id', $activePeriod->id)->first();
        }

        if (!$questionnaire) {
            return response()->json(['message' => 'Belum ada kuesioner aktif'], 404);
        }

        $items = YearlyQuestionItem::with([
            'section',
            'dependencies.dependsOnItem.question',
            'question' => function ($q) {
                $q->where('is_active', true);
            },
            'question.indicatorRecord',
            'question.options' => function ($q) {
                $q->orderBy('sort_order');
            }
        ])
        ->whereHas('question', function ($q) {
            $q->where('is_active', true);
        })
        ->where('yearly_questionnaire_id', $questionnaire->id)
        ->orderBy('sort_order')
        ->get();

        $formattedQuestions = $items->map(function ($item) {
            $q = $item->question;

            $dependencies = $item->dependencies->map(function ($dep) {
                return [
                    'id' => $dep->id,
                    'depends_on_item_id' => $dep->depends_on_item_id,
                    'depends_on_question_code' => $dep->dependsOnItem?->question?->code,
                    'operator' => $dep->operator,
                    'trigger_values' => $dep->trigger_values,
                    'action' => $dep->action,
                    'logic_group' => $dep->logic_group,
                ];
            })->values()->all();

            return [
                'id' => $item->id,
                'parent_item_id' => $item->parent_item_id,
                'section_id' => $item->section_id,
                'section_title' => $item->section?->title,
                'question_id' => $q->id,
                'parent_question_id' => $q->parent_question_id,
                'code' => $q->code,
                'text' => $q->question_text,
                'help_text' => $q->help_text,
                'input_type' => $q->input_type,
                'indicator' => $q->indicatorRecord ? [
                    'id' => $q->indicatorRecord->id,
                    'code' => $q->indicatorRecord->code,
                    'name' => $q->indicatorRecord->name,
                    'short_name' => $q->indicatorRecord->short_name,
                ] : [
                    'name' => $q->indicator,
                ],
                'condition' => [
                    'type' => $q->min_age > 0 ? 'age_min' : ($q->max_age > 0 ? 'age_max' : null),
                    'value' => $q->min_age > 0 ? $q->min_age : ($q->max_age > 0 ? $q->max_age : null),
                    'min_age' => $q->min_age,
                    'max_age' => $q->max_age,
                ],
                'dependencies' => $dependencies,
                'options' => $q->options->map(function ($opt) {
                    return [
                        'id' => $opt->id,
                        'label' => $opt->label,
                        'value' => $opt->value,
                    ];
                }),
                'is_mandatory' => $item->is_mandatory,
            ];
        });

        $sections = $questionnaire->sections->map(function ($sec) {
            return [
                'id' => $sec->id,
                'title' => $sec->title,
                'description' => $sec->description,
                'sort_order' => $sec->sort_order,
            ];
        });

        return response()->json([
            'questionnaire_id' => $questionnaire->id,
            'title' => $questionnaire->title,
            'sections' => $sections,
            'questions' => $formattedQuestions,
        ]);
    }

    public function store(Request $request)
    {
        $request->validate([
            'respondent' => 'required|array',
            'respondent.no_kk' => 'required|string',
            'respondent.nik' => 'required|string',
            'respondent.nama' => 'required|string',
            'respondent.birth_date' => 'nullable|date',
            'respondent.umur' => 'required|numeric',
            'respondent.gender' => 'required|in:L,P',
            'respondent.rt' => 'required|string',
            'respondent.rw' => 'required|string',
            'respondent.alamat' => 'required|string',
            'respondent.education' => 'nullable|string',
            'respondent.occupation' => 'nullable|string',
            'respondent.village_id' => 'nullable|string',
            'surveyor_role' => 'nullable|string',
            'responses' => 'required|array',
            'questionnaire_id' => 'required|exists:mstr_yearly_questionnaires,id',
        ]);

        $activePeriod = Period::where('is_active', true)->orderByDesc('year')->orderByDesc('id')->first();
        if (!$activePeriod) {
            return response()->json(['message' => 'Tidak ada periode aktif untuk menyimpan survei'], 400);
        }

        // Validate server-side branching and responses
        $sanitizedResponses = SurveyBranchingEvaluator::validateAndFilter(
            (int) $request->questionnaire_id,
            (int) $request->respondent['umur'],
            $request->respondent['gender'] ?? null,
            $request->responses
        );

        $user = $request->user();

        DB::beginTransaction();
        try {
            $villageId = !empty($request->respondent['village_id'])
                ? $request->respondent['village_id']
                : $user->village_id;

            if (!$villageId && $user->puskesmas_id) {
                $pkmVillage = DB::table('mstr_faskes_villages')
                    ->where('faskes_id', $user->puskesmas_id)
                    ->first();
                if ($pkmVillage) {
                    $villageId = $pkmVillage->village_id;
                }
            }

            if (!$villageId) {
                $village = DB::table('reg_villages')->first();
                if (!$village) {
                    throw new \Exception('Tidak ada data desa (village) di database dan user belum di-assign ke desa.');
                }
                $villageId = $village->id;
            }

            $household = Household::updateOrCreate(
                ['no_kk' => $request->respondent['no_kk']],
                [
                    'head_of_family_name' => $request->respondent['nama'],
                    'village_id' => $villageId,
                    'rw' => $request->respondent['rw'],
                    'rt' => $request->respondent['rt'],
                ]
            );

            $respondent = Respondent::updateOrCreate(
                ['nik' => $request->respondent['nik']],
                [
                    'household_id' => $household->id,
                    'name' => $request->respondent['nama'],
                    'gender' => $request->respondent['gender'],
                    'birth_date' => !empty($request->respondent['birth_date']) ? $request->respondent['birth_date'] : null,
                    'education' => $request->respondent['education'] ?? null,
                    'occupation' => $request->respondent['occupation'] ?? null,
                ]
            );

            // Determine survey_type: INITIAL or RESURVEY
            $hasPrevious = Survey::where('respondent_id', $respondent->id)
                ->where('period_id', $activePeriod->id)
                ->whereNotIn('status', ['DRAFT', 'VOID'])
                ->exists();

            $surveyType = $hasPrevious ? 'RESURVEY' : 'INITIAL';

            $surveyorRole = $request->surveyor_role ?: ($user->hasRole('puskesmas') ? 'TENAGA_KESEHATAN' : ($user->hasRole('nakes') ? 'TENAGA_KESEHATAN' : ($user->hasRole('admin') ? 'ADMIN' : 'KADER')));

            $survey = Survey::create([
                'id' => Str::uuid(),
                'yearly_questionnaire_id' => $request->questionnaire_id,
                'period_id' => $activePeriod->id,
                'surveyor_user_id' => $user->id,
                'surveyor_role' => $surveyorRole,
                'respondent_id' => $respondent->id,
                'age_at_survey' => $request->respondent['umur'],
                'status' => 'SUBMITTED',
                'survey_type' => $surveyType,
                'submitted_at' => now(),
            ]);

            foreach ($sanitizedResponses as $resp) {
                SurveyAnswer::create([
                    'survey_id' => $survey->id,
                    'yearly_question_item_id' => $resp['question_item_id'],
                    'answer_text' => $resp['answer'],
                    'answer_option_id' => $resp['answer_option_id'],
                ]);
            }

            // Explicit dynamic scoring
            DynamicScoringEngineService::evaluateAndPersist($survey->id);

            // Sync intervention cases
            InterventionCaseSyncService::syncFromSurvey($survey->id, $user->id, $surveyType);

            DB::commit();

            return response()->json([
                'message' => 'Survei berhasil disimpan',
                'survey_id' => $survey->id,
                'status' => 'SUBMITTED',
            ], 201);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'message' => 'Gagal menyimpan survei: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Edit / revise survey by owner kader.
     */
    public function update(Request $request, string $surveyId)
    {
        $request->validate([
            'revision_reason' => 'required|string|min:3',
            'respondent' => 'required|array',
            'respondent.no_kk' => 'required|string',
            'respondent.nik' => 'required|string',
            'respondent.nama' => 'required|string',
            'respondent.birth_date' => 'nullable|date',
            'respondent.umur' => 'required|numeric',
            'respondent.gender' => 'required|in:L,P',
            'respondent.rt' => 'required|string',
            'respondent.rw' => 'required|string',
            'respondent.alamat' => 'required|string',
            'respondent.education' => 'nullable|string',
            'respondent.occupation' => 'nullable|string',
            'respondent.village_id' => 'nullable|string',
            'surveyor_role' => 'nullable|string',
            'responses' => 'required|array',
        ]);

        $user = $request->user();
        $survey = Survey::with(['respondent.household', 'period', 'answers.questionItem.question.options'])->findOrFail($surveyId);

        // Verification checks
        if ((int) $survey->surveyor_user_id !== (int) $user->id) {
            return response()->json(['message' => 'Hanya kader pengisi yang dapat mengubah survei ini.'], 403);
        }

        if ($survey->status === 'VOID') {
            return response()->json(['message' => 'Survei yang dibatalkan (VOID) tidak dapat diubah.'], 422);
        }

        if (!$survey->period || !$survey->period->is_active) {
            return response()->json(['message' => 'Survei dari periode yang sudah ditutup tidak dapat diubah.'], 422);
        }

        // Check is_latest
        $summary = DB::table('summary_surveys')->where('survey_id', $survey->id)->first();
        if (!$summary || (int) $summary->is_latest !== 1) {
            return response()->json(['message' => 'Hanya survei terbaru dari responden yang dapat diubah.'], 422);
        }

        // Check if there are active reassessment child surveys
        $hasReassessments = Survey::where('parent_survey_id', $survey->id)
            ->where('survey_type', 'REASSESSMENT')
            ->whereNotIn('status', ['DRAFT', 'VOID'])
            ->exists();

        if ($hasReassessments) {
            return response()->json(['message' => 'Survei sudah memiliki riwayat penilaian ulang lanjutan sehingga tidak dapat diubah langsung.'], 422);
        }

        // NIK and No KK cannot be changed via edit
        if ($request->respondent['nik'] !== $survey->respondent->nik || $request->respondent['no_kk'] !== $survey->respondent->household->no_kk) {
            return response()->json([
                'message' => 'NIK dan No. KK tidak dapat diubah melalui fitur ubah survei. Gunakan pembatalan survei (VOID) oleh puskesmas/admin jika data responden salah orang.',
            ], 422);
        }

        // Validate server-side branching and responses
        $sanitizedResponses = SurveyBranchingEvaluator::validateAndFilter(
            (int) $survey->yearly_questionnaire_id,
            (int) $request->respondent['umur'],
            $request->respondent['gender'] ?? null,
            $request->responses
        );

        DB::beginTransaction();
        try {
            // Snapshot before
            $beforeAnswers = [];
            foreach ($survey->answers as $ans) {
                $beforeAnswers[$ans->yearly_question_item_id] = [
                    'answer_text' => $ans->answer_text,
                    'answer_option_id' => $ans->answer_option_id,
                ];
            }

            $beforeSummary = DB::table('summary_survey_indicators')
                ->where('survey_id', $survey->id)
                ->get()
                ->toArray();

            $beforeData = [
                'respondent' => [
                    'name' => $survey->respondent->name,
                    'age' => $survey->age_at_survey,
                    'gender' => $survey->respondent->gender,
                    'rt' => $survey->respondent->household->rt,
                    'rw' => $survey->respondent->household->rw,
                ],
                'answers' => $beforeAnswers,
            ];

            // Apply updates
            $survey->respondent->household->update([
                'head_of_family_name' => $request->respondent['nama'],
                'rw' => $request->respondent['rw'],
                'rt' => $request->respondent['rt'],
            ]);

            $respondentUpdateData = [
                'name' => $request->respondent['nama'],
                'gender' => $request->respondent['gender'],
                'education' => $request->respondent['education'] ?? $survey->respondent->education,
                'occupation' => $request->respondent['occupation'] ?? $survey->respondent->occupation,
            ];
            if (isset($request->respondent['birth_date'])) {
                $respondentUpdateData['birth_date'] = !empty($request->respondent['birth_date']) ? $request->respondent['birth_date'] : null;
            }
            $survey->respondent->update($respondentUpdateData);

            $newRevisionNo = ((int) $survey->revision_count) + 1;
            $surveyUpdateData = [
                'age_at_survey' => $request->respondent['umur'],
                'revision_count' => $newRevisionNo,
                'last_revised_at' => now(),
            ];
            if ($request->filled('surveyor_role')) {
                $surveyUpdateData['surveyor_role'] = $request->surveyor_role;
            }
            $survey->update($surveyUpdateData);

            // Replace answers
            SurveyAnswer::where('survey_id', $survey->id)->delete();
            $afterAnswers = [];
            foreach ($sanitizedResponses as $resp) {
                SurveyAnswer::create([
                    'survey_id' => $survey->id,
                    'yearly_question_item_id' => $resp['question_item_id'],
                    'answer_text' => $resp['answer'],
                    'answer_option_id' => $resp['answer_option_id'],
                ]);

                $afterAnswers[$resp['question_item_id']] = [
                    'answer_text' => $resp['answer'],
                    'answer_option_id' => $resp['answer_option_id'],
                ];
            }

            // Recalculate dynamic scoring
            DynamicScoringEngineService::evaluateAndPersist($survey->id);

            $afterSummary = DB::table('summary_survey_indicators')
                ->where('survey_id', $survey->id)
                ->get()
                ->toArray();

            $afterData = [
                'respondent' => [
                    'name' => $request->respondent['nama'],
                    'age' => $request->respondent['umur'],
                    'gender' => $request->respondent['gender'],
                    'rt' => $request->respondent['rt'],
                    'rw' => $request->respondent['rw'],
                ],
                'answers' => $afterAnswers,
            ];

            // Record revision snapshot
            SurveyRevision::create([
                'survey_id' => $survey->id,
                'revision_no' => $newRevisionNo,
                'edited_by' => $user->id,
                'reason' => $request->revision_reason,
                'before' => $beforeData,
                'after' => $afterData,
                'summary_before' => $beforeSummary,
                'summary_after' => $afterSummary,
            ]);

            // Synchronize intervention cases with context CORRECTION
            InterventionCaseSyncService::syncFromSurvey($survey->id, $user->id, 'CORRECTION');

            DB::commit();

            return response()->json([
                'message' => 'Survei berhasil diperbarui',
                'survey_id' => $survey->id,
                'revision_count' => $newRevisionNo,
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'message' => 'Gagal memperbarui survei: ' . $e->getMessage(),
            ], 500);
        }
    }

    public function history(Request $request)
    {
        $user = $request->user();
        $perPage = $request->input('perPage', 10);
        $search = $request->input('search');
        $districtId = $request->input('districtId');
        $villageId = $request->input('villageId');
        $validationStatus = $request->input('validationStatus');
        $healthStatus = $request->input('healthStatus');

        $query = Survey::with([
            'respondent.household.village.district',
            'summary',
            'cases' => function ($q) {
                $q->latest();
            },
        ])
        ->where('status', '!=', 'VOID')
        ->orderBy('submitted_at', 'desc');

        if ($user->hasRole('puskesmas') && !$user->hasRole('admin')) {
            $query->where(function ($q) use ($user) {
                $q->where('surveyor_user_id', $user->id)
                  ->orWhereHas('summary', fn($sq) => $sq->where('puskesmas_id', $user->puskesmas_id));
            });
        } elseif (!$user->hasRole('admin')) {
            $query->where('surveyor_user_id', $user->id);
        }

        if ($search) {
            $query->where(function ($q) use ($search) {
                $q->where('id', 'like', "%$search%")
                  ->orWhereHas('respondent', function ($q2) use ($search) {
                      $q2->where('name', 'like', "%$search%")
                         ->orWhere('nik', 'like', "%$search%")
                         ->orWhereHas('household', function ($q3) use ($search) {
                             $q3->where('head_of_family_name', 'like', "%$search%")
                                ->orWhere('no_kk', 'like', "%$search%");
                         });
                  });
            });
        }

        if ($villageId) {
            $query->whereHas('respondent.household', function ($q) use ($villageId) {
                $q->where('village_id', $villageId);
            });
        }

        if ($districtId) {
            $query->whereHas('respondent.household.village', function ($q) use ($districtId) {
                $q->where('district_id', $districtId);
            });
        }

        if ($validationStatus) {
            $query->where('status', $validationStatus);
        }

        if ($healthStatus === 'SEHAT') {
            $query->whereHas('summary', function ($q) {
                $q->where('is_healthy', 1);
            });
        } elseif ($healthStatus === 'TIDAK_SEHAT') {
            $query->whereHas('summary', function ($q) {
                $q->where('is_healthy', 0);
            });
        }

        $paginator = $query->paginate($perPage);

        $items = collect($paginator->items())->map(function ($survey) {
            $summary = $survey->summary;
            $iksScore = $summary ? (float) $summary->iks_score : 0.0;
            $isHealthy = $summary ? ((int) $summary->is_healthy === 1) : false;
            $healthStatusVal = $isHealthy ? 'SEHAT' : 'TIDAK_SEHAT';

            // Active intervention cases for this survey
            $cases = $survey->cases ?? collect();
            $interventionStatus = $this->resolveCaseStatusLabel($cases, $isHealthy);

            return [
                'id' => $survey->id,
                'respondentNik' => $survey->respondent->nik ?? '-',
                'householdNo' => $survey->respondent->household->no_kk ?? '-',
                'householdHead' => $survey->respondent->household->head_of_family_name ?? '-',
                'respondentName' => $survey->respondent->name ?? '-',
                'submittedAt' => $survey->submitted_at,
                'iksScore' => $iksScore,
                'healthStatus' => $healthStatusVal,
                'validationStatus' => $survey->status,
                'interventionStatus' => $interventionStatus,
                'revisionCount' => (int) $survey->revision_count,
                'lastRevisedAt' => $survey->last_revised_at,
                'surveyType' => $survey->survey_type ?? 'INITIAL',
                'isLatest' => $summary ? ((int) $summary->is_latest === 1) : false,
            ];
        });

        return response()->json([
            'data' => $items,
            'meta' => [
                'page' => $paginator->currentPage(),
                'perPage' => $paginator->perPage(),
                'total' => $paginator->total(),
                'totalPages' => $paginator->lastPage(),
                'from' => $paginator->firstItem(),
                'to' => $paginator->lastItem(),
            ]
        ]);
    }

    public function historyDetail(Request $request, string $surveyId)
    {
        $user = $request->user();

        $query = Survey::with([
            'respondent.household.village.district',
            'answers.questionItem.question.options',
            'answers.questionOption',
            'summary',
            'indicatorSummaries',
            'revisions.editor',
        ])
        ->where('id', $surveyId);

        if ($user->hasRole('puskesmas') && !$user->hasRole('admin')) {
            $query->where(function ($q) use ($user) {
                $q->where('surveyor_user_id', $user->id)
                  ->orWhereHas('summary', fn($sq) => $sq->where('puskesmas_id', $user->puskesmas_id));
            });
        } elseif (!$user->hasRole('admin')) {
            $query->where('surveyor_user_id', $user->id);
        }

        $survey = $query->firstOrFail();

        $summary = $survey->summary;
        $iksScore = $summary ? (float) $summary->iks_score : 0.0;
        $isHealthy = $summary ? ((int) $summary->is_healthy === 1) : false;
        $healthStatusVal = $isHealthy ? 'SEHAT' : 'TIDAK_SEHAT';

        $cases = InterventionCase::where('latest_survey_id', $survey->id)->with('indicator')->get();
        $interventionStatus = $this->resolveCaseStatusLabel($cases, $isHealthy);

        return response()->json([
            'data' => [
                'id' => $survey->id,
                'respondentNik' => $survey->respondent->nik ?? '-',
                'householdNo' => $survey->respondent->household->no_kk ?? '-',
                'householdHead' => $survey->respondent->household->head_of_family_name ?? '-',
                'respondentName' => $survey->respondent->name ?? '-',
                'birthDate' => $survey->respondent->birth_date ? $survey->respondent->birth_date->format('Y-m-d') : null,
                'age' => $survey->age_at_survey,
                'gender' => $survey->respondent->gender ?? '-',
                'rt' => $survey->respondent->household->rt ?? '-',
                'rw' => $survey->respondent->household->rw ?? '-',
                'address' => $survey->respondent->household->address ?? '-',
                'submittedAt' => $survey->submitted_at,
                'iksScore' => $iksScore,
                'healthStatus' => $healthStatusVal,
                'validationStatus' => $survey->status,
                'interventionStatus' => $interventionStatus,
                'revisionCount' => (int) $survey->revision_count,
                'lastRevisedAt' => $survey->last_revised_at,
                'surveyType' => $survey->survey_type ?? 'INITIAL',
                'isLatest' => $summary ? ((int) $summary->is_latest === 1) : false,
                'canEdit' => ($survey->status !== 'VOID' && $summary && (int) $summary->is_latest === 1 && $survey->period?->is_active),
                'indicators' => $survey->indicatorSummaries->map(function ($ind) {
                    return [
                        'indicator_id' => $ind->indicator_id,
                        'name' => $ind->indicator_name,
                        'is_applicable' => (bool) $ind->is_applicable,
                        'is_healthy' => (bool) $ind->is_healthy,
                    ];
                }),
                'cases' => $cases->map(function ($c) {
                    return [
                        'id' => $c->id,
                        'indicator_name' => $c->indicator?->name ?? 'Indikator ' . $c->indicator_id,
                        'status' => $c->status,
                        'priority' => $c->priority,
                        'scheduled_at' => $c->scheduled_at,
                    ];
                }),
                'answers' => $survey->answers->map(function ($answer) {
                    $question = $answer->questionItem?->question;
                    $option = $answer->questionOption;

                    // If option exists, display its label (crucial for PHS-207 where label is "Tidak" / "YA")
                    $displayLabel = $option ? $option->label : $answer->answer_text;

                    return [
                        'question_item_id' => $answer->yearly_question_item_id,
                        'question_code' => $question?->code,
                        'question_text' => $question?->question_text ?? 'Pertanyaan tidak ditemukan',
                        'answer_option_id' => $answer->answer_option_id,
                        'raw_value' => $answer->answer_text,
                        'answer_label' => $displayLabel,
                        'answer_text' => $displayLabel,
                    ];
                })->values()->all(),
                'revisions' => $survey->revisions->map(function ($rev) {
                    return [
                        'revision_no' => $rev->revision_no,
                        'editor_name' => $rev->editor?->full_name ?? $rev->editor?->name ?? 'Kader',
                        'reason' => $rev->reason,
                        'created_at' => $rev->created_at,
                    ];
                }),
            ],
        ]);
    }

    private function resolveCaseStatusLabel($cases, bool $isHealthy): string
    {
        if ($isHealthy) {
            return 'Tidak perlu intervensi';
        }

        if ($cases->isEmpty()) {
            return 'Belum intervensi';
        }

        // If any case is awaiting reassessment
        if ($cases->contains('status', 'AWAITING_REASSESSMENT')) {
            return 'Menunggu Penilaian Ulang';
        }

        // If any case is in progress
        if ($cases->contains('status', 'IN_PROGRESS')) {
            return 'Sedang Berjalan';
        }

        // If any case is scheduled
        if ($cases->contains('status', 'SCHEDULED')) {
            return 'Terjadwal';
        }

        // If all cases resolved
        if ($cases->every(fn($c) => in_array($c->status, ['RESOLVED', 'CORRECTED', 'NOT_APPLICABLE'], true))) {
            return 'Selesai';
        }

        return 'Perlu Tindakan';
    }
}
