<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\District;
use App\Models\Faskes;
use App\Models\Indicator;
use App\Models\InterventionCase;
use App\Models\InterventionCaseEvent;
use App\Models\User;
use App\Models\Village;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class InterventionMonitoringController extends Controller
{
    /**
     * List all cases for admin/puskesmas monitoring.
     */
    public function index(Request $request)
    {
        $user = $request->user();
        $perPage = (int) $request->input('perPage', 10);
        $search = $request->input('search');
        $status = $request->input('status');
        $priority = $request->input('priority');
        $indicatorId = $request->input('indicator_id');
        $puskesmasId = $request->input('puskesmas_id');
        $districtId = $request->input('district_id');
        $villageId = $request->input('village_id');
        $kaderId = $request->input('kader_id');

        $query = InterventionCase::with([
            'respondent.household.village.district',
            'indicator',
            'assignedKader',
            'puskesmas',
            'visits' => fn($q) => $q->latest('visited_at'),
        ]);

        // Scoping: Puskesmas role is strictly scoped to own puskesmas_id
        if ($user->hasRole('puskesmas') && !$user->hasRole('admin')) {
            $query->where('puskesmas_id', $user->puskesmas_id);
        } elseif ($puskesmasId) {
            $query->where('puskesmas_id', $puskesmasId);
        }

        if ($status) {
            if ($status === 'OVERDUE') {
                $query->whereIn('status', ['OPEN', 'SCHEDULED', 'IN_PROGRESS'])
                      ->where('next_visit_at', '<', now());
            } else {
                $query->where('status', $status);
            }
        }

        if ($indicatorId) {
            $query->where('indicator_id', $indicatorId);
        }

        if ($districtId) {
            $query->where('district_id', $districtId);
        }

        if ($villageId) {
            $query->where('village_id', $villageId);
        }

        if ($kaderId) {
            $query->where('assigned_kader_id', $kaderId);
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
                })->orWhereHas('assignedKader', function ($q2) use ($search) {
                    $q2->where('name', 'like', "%{$search}%")
                       ->orWhere('full_name', 'like', "%{$search}%");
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
                'respondent_name' => $case->respondent?->name ?? '-',
                'respondent_nik' => $case->respondent?->nik ?? '-',
                'no_kk' => $case->respondent?->household?->no_kk ?? '-',
                'head_of_family' => $case->respondent?->household?->head_of_family_name ?? '-',
                'puskesmas_name' => $case->puskesmas?->name ?? 'Puskesmas',
                'village_name' => $case->respondent?->household?->village?->name ?? '-',
                'district_name' => $case->respondent?->household?->village?->district?->name ?? '-',
                'kader_id' => $case->assigned_kader_id,
                'assigned_kader_id' => $case->assigned_kader_id,
                'kader_name' => $case->assignedKader?->full_name ?? $case->assignedKader?->name ?? 'Belum Ditugaskan',
                'indicator_id' => $case->indicator_id,
                'indicator_name' => $case->indicator?->name ?? 'Indikator ' . $case->indicator_id,
                'status' => $case->status,
                'priority' => $case->priority,
                'is_overdue' => $case->is_overdue,
                'scheduled_at' => $case->scheduled_at,
                'next_visit_at' => $case->next_visit_at,
                'last_visit_at' => $case->last_visit_at,
                'opened_at' => $case->opened_at,
                'closed_at' => $case->closed_at,
                'closed_reason' => $case->closed_reason,
                'visits_count' => $case->visits->count(),
                'latest_visit_notes' => $latestVisit?->result_notes,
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
                'puskesmas' => $case->puskesmas ? [
                    'id' => $case->puskesmas->id,
                    'name' => $case->puskesmas->name,
                ] : null,
            ];
        });

        // Filter priority in memory if explicitly filtered
        if ($priority) {
            $items = $items->filter(fn($item) => $item['priority'] === $priority)->values();
        }

        // Summary stats
        $baseStatQuery = InterventionCase::query();
        if ($user->hasRole('puskesmas') && !$user->hasRole('admin')) {
            $baseStatQuery->where('puskesmas_id', $user->puskesmas_id);
        }

        $stats = [
            'total' => (clone $baseStatQuery)->count(),
            'open' => (clone $baseStatQuery)->where('status', 'OPEN')->count(),
            'in_progress' => (clone $baseStatQuery)->whereIn('status', ['SCHEDULED', 'IN_PROGRESS', 'AWAITING_REASSESSMENT'])->count(),
            'resolved' => (clone $baseStatQuery)->whereIn('status', ['RESOLVED', 'CORRECTED'])->count(),
            'cancelled' => (clone $baseStatQuery)->where('status', 'CANCELLED')->count(),
            'overdue' => (clone $baseStatQuery)->whereIn('status', ['OPEN', 'SCHEDULED', 'IN_PROGRESS'])->where('next_visit_at', '<', now())->count(),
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
     * Provide filter options from real DB.
     */
    public function options(Request $request)
    {
        $user = $request->user();

        $puskesmasQuery = Faskes::where('type', 'PUSKESMAS')->where('is_active', true);
        if ($user->hasRole('puskesmas') && !$user->hasRole('admin')) {
            $puskesmasQuery->where('id', $user->puskesmas_id);
        }
        $puskesmasList = $puskesmasQuery->get(['id', 'name', 'code']);

        $indicators = Indicator::where('is_active', true)->orderBy('id')->get(['id', 'name', 'code']);

        $districtIds = DB::table('mstr_faskes_villages as fv')
            ->join('reg_villages as v', 'fv.village_id', '=', 'v.id')
            ->when($user->hasRole('puskesmas') && !$user->hasRole('admin') && $user->puskesmas_id, fn ($q) => $q->where('fv.faskes_id', $user->puskesmas_id))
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

        $kaderQuery = User::whereHas('role', fn ($q) => $q->where('code', 'kader')->orWhere('name', 'kader'))
            ->where('is_active', true);
        if ($user->hasRole('puskesmas') && !$user->hasRole('admin')) {
            $kaderQuery->where('puskesmas_id', $user->puskesmas_id);
        }
        $kaders = $kaderQuery->get(['id', 'name', 'full_name', 'puskesmas_id']);

        return response()->json([
            'puskesmas' => $puskesmasList,
            'indicators' => $indicators,
            'districts' => $districts,
            'villages' => $villages,
            'kaders' => $kaders->map(fn($k) => [
                'id' => $k->id,
                'name' => $k->full_name ?: $k->name,
                'puskesmas_id' => $k->puskesmas_id,
            ]),
            'statuses' => [
                ['value' => 'OPEN', 'label' => 'Belum Ditindaklanjuti'],
                ['value' => 'SCHEDULED', 'label' => 'Terjadwal'],
                ['value' => 'IN_PROGRESS', 'label' => 'Sedang Berjalan'],
                ['value' => 'AWAITING_REASSESSMENT', 'label' => 'Menunggu Penilaian Ulang'],
                ['value' => 'RESOLVED', 'label' => 'Selesai (Sehat)'],
                ['value' => 'CORRECTED', 'label' => 'Selesai (Koreksi)'],
                ['value' => 'NOT_APPLICABLE', 'label' => 'Tidak Berlaku'],
                ['value' => 'CANCELLED', 'label' => 'Dibatalkan'],
                ['value' => 'OVERDUE', 'label' => 'Terlambat (Overdue)'],
            ],
            'priorities' => [
                ['value' => 'HIGH', 'label' => 'Tinggi (High)'],
                ['value' => 'MEDIUM', 'label' => 'Sedang (Medium)'],
            ],
        ]);
    }

    /**
     * Reassign case to another kader.
     */
    public function reassign(Request $request, $caseId)
    {
        $request->validate([
            'kader_id' => 'required|exists:users,id',
        ]);

        $user = $request->user();
        $case = InterventionCase::findOrFail($caseId);

        if ($user->hasRole('puskesmas') && !$user->hasRole('admin') && (int) $case->puskesmas_id !== (int) $user->puskesmas_id) {
            return response()->json(['message' => 'Anda tidak berwenang mengalihkan kasus dari puskesmas lain.'], 403);
        }

        $newKader = User::findOrFail($request->kader_id);
        if ($user->hasRole('puskesmas') && !$user->hasRole('admin') && (int) $newKader->puskesmas_id !== (int) $user->puskesmas_id) {
            return response()->json(['message' => 'Kader tujuan harus berada di puskesmas yang sama.'], 422);
        }

        $oldKaderId = $case->assigned_kader_id;
        $case->update([
            'assigned_kader_id' => $newKader->id,
        ]);

        InterventionCaseEvent::create([
            'case_id' => $case->id,
            'actor_user_id' => $user->id,
            'event' => 'REASSIGNED',
            'from_status' => $case->status,
            'to_status' => $case->status,
            'metadata' => [
                'from_kader_id' => $oldKaderId,
                'to_kader_id' => $newKader->id,
                'to_kader_name' => $newKader->full_name ?? $newKader->name,
            ],
        ]);

        return response()->json([
            'message' => 'Penugasan kader berhasil dialihkan',
            'case' => $case,
        ]);
    }

    /**
     * Cancel case with required reason.
     */
    public function cancel(Request $request, $caseId)
    {
        $request->validate([
            'reason' => 'required|string|min:5',
        ]);

        $user = $request->user();
        $case = InterventionCase::findOrFail($caseId);

        if ($user->hasRole('puskesmas') && !$user->hasRole('admin') && (int) $case->puskesmas_id !== (int) $user->puskesmas_id) {
            return response()->json(['message' => 'Anda tidak berwenang membatalkan kasus dari puskesmas lain.'], 403);
        }

        $fromStatus = $case->status;
        $case->update([
            'status' => 'CANCELLED',
            'closed_at' => now(),
            'closed_reason' => $request->reason,
            'open_key' => null,
        ]);

        InterventionCaseEvent::create([
            'case_id' => $case->id,
            'actor_user_id' => $user->id,
            'event' => 'CANCELLED',
            'from_status' => $fromStatus,
            'to_status' => 'CANCELLED',
            'metadata' => ['reason' => $request->reason],
        ]);

        return response()->json([
            'message' => 'Kasus intervensi berhasil dibatalkan',
            'case' => $case,
        ]);
    }

    /**
     * Reopen a cancelled case.
     */
    public function reopen(Request $request, $caseId)
    {
        $request->validate([
            'reason' => 'required|string|min:5',
        ]);

        $user = $request->user();
        if (!$user->hasRole('admin')) {
            return response()->json(['message' => 'Hanya admin yang dapat membuka kembali kasus yang dibatalkan.'], 403);
        }

        $case = InterventionCase::findOrFail($caseId);
        if ($case->status !== 'CANCELLED') {
            return response()->json(['message' => 'Hanya kasus dengan status CANCELLED yang dapat dibuka kembali.'], 422);
        }

        $openKey = "{$case->respondent_id}-{$case->period_id}-{$case->indicator_id}";

        // Ensure no active case exists for this key
        $activeExists = InterventionCase::where('open_key', $openKey)->exists();
        if ($activeExists) {
            return response()->json(['message' => 'Sudah terdapat kasus aktif lain untuk indikator dan responden ini.'], 422);
        }

        $case->update([
            'status' => 'OPEN',
            'closed_at' => null,
            'closed_reason' => null,
            'open_key' => $openKey,
        ]);

        InterventionCaseEvent::create([
            'case_id' => $case->id,
            'actor_user_id' => $user->id,
            'event' => 'REOPENED',
            'from_status' => 'CANCELLED',
            'to_status' => 'OPEN',
            'metadata' => ['reason' => $request->reason],
        ]);

        return response()->json([
            'message' => 'Kasus berhasil dibuka kembali',
            'case' => $case,
        ]);
    }
}
