<?php

namespace App\Http\Controllers;

use App\Models\District;
use App\Models\Faskes;
use App\Models\InterventionCase;
use App\Models\Period;
use App\Models\Survey;
use App\Models\Village;
use App\Services\DynamicScoringEngineService;
use App\Services\InterventionCaseSyncService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SurveyDatabaseController extends Controller
{
    /**
     * List survey records for admin & puskesmas Database Survei.
     */
    public function records(Request $request)
    {
        $user = $request->user();
        $perPage = (int) $request->input('perPage', 10);
        $search = $request->input('search');
        $periodId = $request->input('period_id');
        $puskesmasId = $request->input('puskesmas_id');
        $districtId = $request->input('district_id');
        $villageId = $request->input('village_id');
        $healthStatus = $request->input('health_status');
        $status = $request->input('status');
        $puskesmasValidationStatus = $request->input('puskesmas_validation_status');
        $dinkesValidationStatus = $request->input('dinkes_validation_status');

        $query = Survey::with([
            'respondent.household.village.district',
            'surveyor',
            'puskesmasValidator:id,name,full_name',
            'dinkesValidator:id,name,full_name',
            'summary',
            'period',
            'indicatorSummaries',
        ])
        ->where('status', '!=', 'DRAFT');

        // Scoping: puskesmas role is scoped to own faskes
        if ($user->hasRole('puskesmas') && !$user->hasRole('admin')) {
            $query->whereHas('summary', fn($q) => $q->where('puskesmas_id', $user->puskesmas_id));
        } elseif ($puskesmasId) {
            $query->whereHas('summary', fn($q) => $q->where('puskesmas_id', $puskesmasId));
        }

        if ($periodId) {
            $query->where('period_id', $periodId);
        }

        if ($status) {
            $query->where('status', $status);
        }

        if ($puskesmasValidationStatus) {
            $query->where('puskesmas_validation_status', strtoupper($puskesmasValidationStatus));
        }

        if ($dinkesValidationStatus) {
            $query->where('dinkes_validation_status', strtoupper($dinkesValidationStatus));
        }

        if ($districtId) {
            $query->whereHas('respondent.household.village', fn($q) => $q->where('district_id', $districtId));
        }

        if ($villageId) {
            $query->whereHas('respondent.household', fn($q) => $q->where('village_id', $villageId));
        }

        if ($healthStatus === 'SEHAT') {
            $query->whereHas('summary', fn($q) => $q->where('is_healthy', 1));
        } elseif ($healthStatus === 'TIDAK_SEHAT') {
            $query->whereHas('summary', fn($q) => $q->where('is_healthy', 0));
        }

        if ($search) {
            $query->where(function ($q) use ($search) {
                $q->where('id', 'like', "%{$search}%")
                  ->orWhereHas('respondent', function ($q2) use ($search) {
                      $q2->where('name', 'like', "%{$search}%")
                         ->orWhere('nik', 'like', "%{$search}%")
                         ->orWhereHas('household', function ($q3) use ($search) {
                             $q3->where('no_kk', 'like', "%{$search}%")
                                ->orWhere('head_of_family_name', 'like', "%{$search}%");
                         });
                  });
            });
        }

        $paginator = $query->orderBy('submitted_at', 'desc')->paginate($perPage);

        $items = collect($paginator->items())->map(function ($survey) {
            $summary = $survey->summary;
            $isHealthy = $summary ? ((int) $summary->is_healthy === 1) : false;
            $iksScore = $summary ? (float) $summary->iks_score : 0.0;

            // Get intervention status
            $cases = InterventionCase::where('latest_survey_id', $survey->id)->get();
            $caseStatus = 'Tidak Ada Kasus';
            if ($cases->isNotEmpty()) {
                $openCount = $cases->whereIn('status', ['OPEN', 'SCHEDULED', 'IN_PROGRESS', 'AWAITING_REASSESSMENT'])->count();
                $resolvedCount = $cases->whereIn('status', ['RESOLVED', 'CORRECTED'])->count();
                $caseStatus = $openCount > 0 ? "{$openCount} Perlu Intervensi" : "{$resolvedCount} Kasus Selesai";
            }

            return [
                'id' => $survey->id,
                'respondent_name' => $survey->respondent?->name ?? '-',
                'respondent_nik' => $survey->respondent?->nik ?? '-',
                'no_kk' => $survey->respondent?->household?->no_kk ?? '-',
                'head_of_family' => $survey->respondent?->household?->head_of_family_name ?? '-',
                'age' => $survey->age_at_survey,
                'gender' => $survey->respondent?->gender ?? '-',
                'village_name' => $survey->respondent?->household?->village?->name ?? '-',
                'district_name' => $survey->respondent?->household?->village?->district?->name ?? '-',
                'surveyor_name' => $survey->surveyor?->full_name ?? $survey->surveyor?->name ?? '-',
                'submitted_at' => $survey->submitted_at,
                'iks_score' => $iksScore,
                'is_healthy' => $isHealthy,
                'health_status' => $isHealthy ? 'SEHAT' : 'TIDAK_SEHAT',
                'status' => $survey->status,
                'puskesmas_validation_status' => $survey->puskesmas_validation_status ?: 'PENDING',
                'puskesmas_validated_at' => $survey->puskesmas_validated_at,
                'puskesmas_validated_by_name' => $survey->puskesmasValidator?->full_name ?? $survey->puskesmasValidator?->name,
                'puskesmas_validation_note' => $survey->puskesmas_validation_note,
                'dinkes_validation_status' => $survey->dinkes_validation_status ?: 'PENDING',
                'dinkes_validated_at' => $survey->dinkes_validated_at,
                'dinkes_validated_by_name' => $survey->dinkesValidator?->full_name ?? $survey->dinkesValidator?->name,
                'dinkes_validation_note' => $survey->dinkes_validation_note,
                'survey_type' => $survey->survey_type ?? 'INITIAL',
                'revision_count' => (int) $survey->revision_count,
                'last_revised_at' => $survey->last_revised_at,
                'is_latest' => $summary ? ((int) $summary->is_latest === 1) : false,
                'case_summary' => $caseStatus,
            ];
        });

        // Overall stats
        $baseStatQuery = Survey::where('status', '!=', 'DRAFT');
        if ($user->hasRole('puskesmas') && !$user->hasRole('admin')) {
            $baseStatQuery->whereHas('summary', fn($q) => $q->where('puskesmas_id', $user->puskesmas_id));
        }

        $stats = [
            'total_surveys' => (clone $baseStatQuery)->count(),
            'healthy_count' => (clone $baseStatQuery)->whereHas('summary', fn($q) => $q->where('is_healthy', 1))->count(),
            'unhealthy_count' => (clone $baseStatQuery)->whereHas('summary', fn($q) => $q->where('is_healthy', 0))->count(),
            'void_count' => (clone $baseStatQuery)->where('status', 'VOID')->count(),
        ];

        return response()->json([
            'data' => $items,
            'stats' => $stats,
            'meta' => [
                'page' => $paginator->currentPage(),
                'perPage' => $paginator->perPage(),
                'total' => $paginator->total(),
                'totalPages' => $paginator->lastPage(),
            ],
        ]);
    }

    /**
     * Options for Database filter.
     */
    public function options(Request $request)
    {
        $user = $request->user();

        $periods = Period::orderBy('start_date', 'desc')->get(['id', 'name', 'is_active']);

        $puskesmasQuery = Faskes::where('type', 'PUSKESMAS')->where('is_active', true);
        if ($user->hasRole('puskesmas') && !$user->hasRole('admin')) {
            $puskesmasQuery->where('id', $user->puskesmas_id);
        }
        $puskesmasList = $puskesmasQuery->get(['id', 'name', 'code']);

        $districtIds = DB::table('mstr_faskes_villages as fv')
            ->join('reg_villages as v', 'fv.village_id', '=', 'v.id')
            ->distinct()
            ->pluck('v.district_id');

        $districts = DB::table('reg_districts')
            ->whereIn('id', $districtIds)
            ->orderBy('name')
            ->get(['id', 'name']);

        $villagesQuery = DB::table('reg_villages as v')
            ->join('mstr_faskes_villages as fv', 'v.id', '=', 'fv.village_id')
            ->select(['v.id', 'v.name', 'v.district_id'])
            ->distinct()
            ->orderBy('v.name');

        if ($user->hasRole('puskesmas') && !$user->hasRole('admin') && $user->puskesmas_id) {
            $villagesQuery->where('fv.faskes_id', $user->puskesmas_id);
        }

        $villages = $villagesQuery->get();

        return response()->json([
            'periods' => $periods,
            'puskesmas' => $puskesmasList,
            'districts' => $districts,
            'villages' => $villages,
        ]);
    }

    /**
     * Show single survey record details with indicators, answers, and revisions.
     */
    public function show(Request $request, string $surveyId)
    {
        $user = $request->user();
        $survey = Survey::with([
            'respondent.household.village.district',
            'surveyor',
            'puskesmasValidator:id,name,full_name',
            'dinkesValidator:id,name,full_name',
            'summary',
            'indicatorSummaries',
            'answers.questionItem.question.options',
            'answers.questionOption',
            'revisions.editor',
            'parentSurvey',
            'childSurveys',
        ])->findOrFail($surveyId);

        if ($user->hasRole('puskesmas') && !$user->hasRole('admin')) {
            $pkmId = $survey->summary?->puskesmas_id ?? $survey->surveyor?->puskesmas_id;
            if ((int) $pkmId !== (int) $user->puskesmas_id) {
                return response()->json(['message' => 'Anda tidak memiliki akses ke survei wilayah puskesmas lain.'], 403);
            }
        }

        $summary = $survey->summary;
        $iksScore = $summary ? (float) $summary->iks_score : 0.0;
        $isHealthy = $summary ? ((int) $summary->is_healthy === 1) : false;

        $cases = InterventionCase::where('latest_survey_id', $survey->id)->with('indicator')->get();

        return response()->json([
            'data' => [
                'id' => $survey->id,
                'respondent' => [
                    'id' => $survey->respondent_id,
                    'name' => $survey->respondent?->name,
                    'nik' => $survey->respondent?->nik,
                    'age' => $survey->age_at_survey,
                    'gender' => $survey->respondent?->gender,
                    'no_kk' => $survey->respondent?->household?->no_kk,
                    'head_of_family' => $survey->respondent?->household?->head_of_family_name,
                    'address' => $survey->respondent?->household?->address,
                    'rt' => $survey->respondent?->household?->rt,
                    'rw' => $survey->respondent?->household?->rw,
                    'village' => $survey->respondent?->household?->village?->name,
                    'district' => $survey->respondent?->household?->village?->district?->name,
                ],
                'surveyor' => [
                    'id' => $survey->surveyor_user_id,
                    'name' => $survey->surveyor?->full_name ?? $survey->surveyor?->name,
                ],
                'submitted_at' => $survey->submitted_at,
                'status' => $survey->status,
                'puskesmas_validation_status' => $survey->puskesmas_validation_status ?: 'PENDING',
                'puskesmas_validated_at' => $survey->puskesmas_validated_at,
                'puskesmas_validated_by_name' => $survey->puskesmasValidator?->full_name ?? $survey->puskesmasValidator?->name,
                'puskesmas_validation_note' => $survey->puskesmas_validation_note,
                'dinkes_validation_status' => $survey->dinkes_validation_status ?: 'PENDING',
                'dinkes_validated_at' => $survey->dinkes_validated_at,
                'dinkes_validated_by_name' => $survey->dinkesValidator?->full_name ?? $survey->dinkesValidator?->name,
                'dinkes_validation_note' => $survey->dinkes_validation_note,
                'survey_type' => $survey->survey_type ?? 'INITIAL',
                'iks_score' => $iksScore,
                'is_healthy' => $isHealthy,
                'health_status' => $isHealthy ? 'SEHAT' : 'TIDAK_SEHAT',
                'is_latest' => $summary ? ((int) $summary->is_latest === 1) : false,
                'revision_count' => (int) $survey->revision_count,
                'last_revised_at' => $survey->last_revised_at,
                'void_reason' => $survey->void_reason,
                'voided_at' => $survey->voided_at,
                'indicators' => $survey->indicatorSummaries->map(fn($ind) => [
                    'indicator_id' => $ind->indicator_id,
                    'name' => $ind->indicator_name,
                    'is_applicable' => (bool) $ind->is_applicable,
                    'is_healthy' => (bool) $ind->is_healthy,
                ]),
                'answers' => $survey->answers->map(function ($ans) {
                    $q = $ans->questionItem?->question;
                    $opt = $ans->questionOption;
                    $displayLabel = $opt ? $opt->label : $ans->answer_text;
                    return [
                        'question_code' => $q?->code,
                        'question_text' => $q?->question_text ?? 'Pertanyaan',
                        'raw_value' => $ans->answer_text,
                        'answer_label' => $displayLabel,
                    ];
                }),
                'cases' => $cases->map(fn($c) => [
                    'id' => $c->id,
                    'indicator_name' => $c->indicator?->name,
                    'status' => $c->status,
                    'priority' => $c->priority,
                    'scheduled_at' => $c->scheduled_at,
                ]),
                'revisions' => $survey->revisions->map(fn($r) => [
                    'revision_no' => $r->revision_no,
                    'editor_name' => $r->editor?->full_name ?? $r->editor?->name,
                    'reason' => $r->reason,
                    'created_at' => $r->created_at,
                ]),
            ],
        ]);
    }

    /**
     * VOID a survey (admin / puskesmas).
     */
    public function void(Request $request, string $surveyId)
    {
        $request->validate([
            'reason' => 'required|string|min:5',
        ]);

        $user = $request->user();
        if (!$user->hasRole('admin') && !$user->hasRole('puskesmas')) {
            return response()->json(['message' => 'Hanya admin atau puskesmas yang dapat membatalkan survei.'], 403);
        }

        $survey = Survey::with(['summary', 'surveyor'])->findOrFail($surveyId);

        if ($user->hasRole('puskesmas') && !$user->hasRole('admin')) {
            $pkmId = $survey->summary?->puskesmas_id ?? $survey->surveyor?->puskesmas_id;
            if ((int) $pkmId !== (int) $user->puskesmas_id) {
                return response()->json(['message' => 'Anda tidak berwenang membatalkan survei puskesmas lain.'], 403);
            }
        }

        if ($survey->status === 'VOID') {
            return response()->json(['message' => 'Survei sudah dalam status VOID.'], 422);
        }

        DB::beginTransaction();
        try {
            $survey->update([
                'status' => 'VOID',
                'void_reason' => $request->reason,
                'voided_by' => $user->id,
                'voided_at' => now(),
            ]);

            // Re-evaluate scoring (will mark is_latest = 0 for this survey)
            DynamicScoringEngineService::evaluateAndPersist($survey->id);

            // Sync cases with VOID context
            InterventionCaseSyncService::syncFromSurvey($survey, $user->id, 'VOID');

            DB::commit();

            return response()->json([
                'message' => 'Survei berhasil dibatalkan (VOID)',
                'survey_id' => $survey->id,
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'message' => 'Gagal membatalkan survei: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Validasi Puskesmas terhadap data survei (Puskesmas / Admin).
     */
    public function validatePuskesmas(Request $request, string $surveyId)
    {
        $validated = $request->validate([
            'decision' => 'required|in:VALID,INVALID,PENDING',
            'note' => 'nullable|string|max:1000',
        ]);

        $user = $request->user();
        if (!$user->hasRole('admin') && !$user->hasRole('puskesmas')) {
            return response()->json(['message' => 'Hanya Puskesmas atau Admin yang berwenang melakukan Validasi Puskesmas.'], 403);
        }

        $survey = Survey::with(['summary', 'surveyor'])->findOrFail($surveyId);

        if ($user->hasRole('puskesmas') && !$user->hasRole('admin')) {
            $pkmId = $survey->summary?->puskesmas_id ?? $survey->surveyor?->puskesmas_id;
            if ((int) $pkmId !== (int) $user->puskesmas_id) {
                return response()->json(['message' => 'Anda tidak berwenang memvalidasi survei puskesmas lain.'], 403);
            }
        }

        if ($survey->status === 'VOID') {
            return response()->json(['message' => 'Survei yang sudah VOID tidak dapat divalidasi.'], 422);
        }

        $decision = strtoupper($validated['decision']);
        $survey->update([
            'puskesmas_validation_status' => $decision,
            'puskesmas_validated_by' => $decision === 'PENDING' ? null : $user->id,
            'puskesmas_validated_at' => $decision === 'PENDING' ? null : now(),
            'puskesmas_validation_note' => $validated['note'] ?? null,
        ]);

        return response()->json([
            'message' => 'Status Validasi Puskesmas berhasil diperbarui.',
            'data' => [
                'id' => $survey->id,
                'puskesmas_validation_status' => $survey->puskesmas_validation_status,
                'puskesmas_validated_at' => $survey->puskesmas_validated_at,
                'puskesmas_validated_by_name' => $decision === 'PENDING' ? null : ($user->full_name ?? $user->name),
                'puskesmas_validation_note' => $survey->puskesmas_validation_note,
            ],
        ]);
    }

    /**
     * Validasi Kabupaten/Kota (Dinkes) terhadap data survei (Dinkes / Admin).
     */
    public function validateDinkes(Request $request, string $surveyId)
    {
        $validated = $request->validate([
            'decision' => 'required|in:VALID,INVALID,PENDING',
            'note' => 'nullable|string|max:1000',
        ]);

        $user = $request->user();
        if (!$user->hasRole('admin') && !$user->hasRole('dinkes')) {
            return response()->json(['message' => 'Hanya Dinas Kesehatan (Kabupaten/Kota) atau Admin yang berwenang melakukan Validasi Kabupaten/Kota.'], 403);
        }

        $survey = Survey::findOrFail($surveyId);

        if ($survey->status === 'VOID') {
            return response()->json(['message' => 'Survei yang sudah VOID tidak dapat divalidasi.'], 422);
        }

        $decision = strtoupper($validated['decision']);
        $survey->update([
            'dinkes_validation_status' => $decision,
            'dinkes_validated_by' => $decision === 'PENDING' ? null : $user->id,
            'dinkes_validated_at' => $decision === 'PENDING' ? null : now(),
            'dinkes_validation_note' => $validated['note'] ?? null,
        ]);

        return response()->json([
            'message' => 'Status Validasi Kabupaten/Kota berhasil diperbarui.',
            'data' => [
                'id' => $survey->id,
                'dinkes_validation_status' => $survey->dinkes_validation_status,
                'dinkes_validated_at' => $survey->dinkes_validated_at,
                'dinkes_validated_by_name' => $decision === 'PENDING' ? null : ($user->full_name ?? $user->name),
                'dinkes_validation_note' => $survey->dinkes_validation_note,
            ],
        ]);
    }
}
