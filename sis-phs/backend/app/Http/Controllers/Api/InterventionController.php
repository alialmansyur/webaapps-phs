<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Indicator;
use App\Models\Intervention;
use App\Models\Survey;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\HttpException;

class InterventionController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();
        $perPage = $request->input('perPage', 10);
        $search = $request->input('search');
        $tab = $request->input('tab', 'belum'); // 'belum' or 'sudah'

        $query = Survey::with([
            'respondent.household.village.district',
            'respondent.household.village.faskes',
            'indicatorSummaries.indicator',
            'summary',
            'interventions' => function ($builder) use ($user) {
                $builder->with('indicator')->where('kader_id', $user->id)->latest();
            },
        ])
        ->where('surveyor_user_id', $user->id)
        ->whereIn('status', ['SUBMITTED', 'APPROVED'])
        ->where(function ($sub) {
            $sub->whereHas('summary', function ($sq) {
                $sq->where('is_iks_unhealthy', 1);
            })
            ->orWhereHas('indicatorSummaries', function ($iq) {
                $iq->where('is_applicable', 1)->where('is_healthy', 0);
            })
            ->orWhereHas('answers', function ($aq) {
                $aq->where('answer_text', 'N');
            });
        });

        if ($tab === 'sudah') {
            $query->whereHas('interventions', function ($builder) use ($user) {
                $builder->where('kader_id', $user->id);
            });
        } else {
            $query->whereDoesntHave('interventions', function ($builder) use ($user) {
                $builder->where('kader_id', $user->id);
            });
        }

        if ($search) {
            $query->whereHas('respondent', function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('nik', 'like', "%{$search}%")
                  ->orWhereHas('household', function ($q2) use ($search) {
                      $q2->where('head_of_family_name', 'like', "%{$search}%");
                  });
            });
        }

        $surveys = $query->latest()->paginate($perPage);

        // Transform data
        $surveys->getCollection()->transform(function ($survey) use ($tab) {
            $respondent = $survey->respondent;
            $household = $respondent?->household;
            $village = $household?->village;
            $district = $village ? $village->district : null;

            // Extract unhealthy indicators for this survey
            $unhealthyIndicators = $survey->indicatorSummaries
                ? $survey->indicatorSummaries
                    ->filter(fn ($ind) => (bool) $ind->is_applicable && ! (bool) $ind->is_healthy)
                    ->map(fn ($ind) => [
                        'id' => $ind->indicator_id,
                        'name' => $ind->indicator_name ?: ($ind->indicator?->name ?? 'Indikator'),
                    ])
                    ->values()
                    ->all()
                : [];

            $item = [
                'id' => $survey->id,
                'respondentName' => $respondent?->name ?? '-',
                'householdHead' => $household?->head_of_family_name ?? '-',
                'householdNo' => $household?->no_kk ?? '-',
                'villageName' => $village->name ?? '-',
                'districtName' => $district->name ?? '-',
                'puskesmasName' => ($village && $village->faskes->count() > 0) ? $village->faskes->first()->name : '-',
                'status' => 'Tidak Sehat',
                'unhealthyIndicators' => $unhealthyIndicators,
            ];

            if ($tab === 'sudah') {
                $intervention = $survey->interventions->first();
                $item['interventionId'] = $intervention?->id;
                $item['indicatorId'] = $intervention?->indicator_id;
                $item['indicatorName'] = $intervention?->indicator?->name;
                $item['topic'] = $intervention?->topic ?? '-';
                $item['result'] = $intervention?->result ?? '-';
                $item['followUp'] = $intervention?->follow_up;
                $item['nextVisitAt'] = $intervention?->next_visit_at;
                $item['intervenedAt'] = $intervention?->created_at;
                $item['status'] = $intervention?->status ?: $this->resolveInterventionProgressStatus($intervention);
                $item['outcomeNotes'] = $intervention?->outcome_notes;
                $item['resurveyId'] = $intervention?->resurvey_id;
            }

            return $item;
        });

        return response()->json($surveys);
    }

    public function log(Request $request)
    {
        $user = $request->user();
        $perPage = $request->input('perPage', 5);

        $query = Intervention::query()
            ->with([
                'survey.respondent.household.village.district',
                'survey.respondent.household.village.faskes',
                'indicator',
                'kader',
            ])
            ->where('kader_id', $user->id)
            ->whereHas('survey', function ($builder) use ($user) {
                $builder->where('surveyor_user_id', $user->id);
            });

        if ($search = $request->input('search')) {
            $query->where(function ($builder) use ($search) {
                $builder->where('topic', 'like', "%{$search}%")
                    ->orWhere('result', 'like', "%{$search}%")
                    ->orWhere('follow_up', 'like', "%{$search}%")
                    ->orWhereHas('survey.respondent', function ($respondentQuery) use ($search) {
                        $respondentQuery->where('name', 'like', "%{$search}%")
                            ->orWhereHas('household', function ($householdQuery) use ($search) {
                                $householdQuery->where('head_of_family_name', 'like', "%{$search}%")
                                    ->orWhere('no_kk', 'like', "%{$search}%");
                            });
                    });
            });
        }

        if ($districtId = $request->input('districtId')) {
            $query->whereHas('survey.respondent.household.village', function ($builder) use ($districtId) {
                $builder->where('district_id', $districtId);
            });
        }

        if ($villageId = $request->input('villageId')) {
            $query->whereHas('survey.respondent.household', function ($builder) use ($villageId) {
                $builder->where('village_id', $villageId);
            });
        }

        if ($status = $request->input('status')) {
            $now = now();

            $query->where(function ($builder) use ($status, $now) {
                if ($status === 'RESOLVED') {
                    $builder->where('status', 'RESOLVED');
                    return;
                }

                if ($status === 'DONE') {
                    $builder->where(function ($q) {
                        $q->where('status', 'DONE')
                          ->orWhere(function ($doneQuery) {
                              $doneQuery->whereNotNull('result')
                                  ->where(function ($sub) {
                                      $sub->whereNull('next_visit_at')->orWhere('follow_up', '=', '');
                                  });
                          });
                    });
                    return;
                }

                if ($status === 'OVERDUE') {
                    $builder->where(function ($q) use ($now) {
                        $q->where('status', 'OVERDUE')
                          ->orWhere(function ($ov) use ($now) {
                              $ov->whereNotNull('next_visit_at')->where('next_visit_at', '<', $now);
                          });
                    });
                    return;
                }

                if ($status === 'SCHEDULED') {
                    $builder->where(function ($q) use ($now) {
                        $q->where('status', 'SCHEDULED')
                          ->orWhere(function ($sc) use ($now) {
                              $sc->whereNotNull('next_visit_at')
                                 ->where('next_visit_at', '>=', $now)
                                 ->where(fn ($sub) => $sub->whereNull('result')->orWhere('result', '=', ''));
                          });
                    });
                    return;
                }

                if ($status === 'ONGOING') {
                    $builder->where(function ($q) use ($now) {
                        $q->where('status', 'ONGOING')
                          ->orWhere(function ($og) use ($now) {
                              $og->whereNotNull('result')
                                 ->where('result', '!=', '')
                                 ->whereNotNull('next_visit_at')
                                 ->where('next_visit_at', '>=', $now);
                          });
                    });
                    return;
                }

                $builder->where(function ($pendingQuery) {
                    $pendingQuery->whereNull('result')
                        ->orWhere('result', '=', '');
                });
            });
        }

        $interventions = $query->latest()->paginate($perPage);
        $interventions->getCollection()->transform(function ($intervention) {
            return $this->transformLogItem($intervention);
        });

        return response()->json($interventions);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'survey_id' => 'required|uuid|exists:trx_surveys,id',
            'indicator_id' => 'nullable|exists:mstr_indicators,id',
            'topic' => 'nullable|string',
            'result' => 'required|string',
            'follow_up' => 'nullable|string',
            'next_visit_at' => 'nullable|date',
            'status' => 'nullable|string|in:SCHEDULED,ONGOING,DONE,RESOLVED',
        ]);

        if (empty($validated['topic']) && !empty($validated['indicator_id'])) {
            $indicator = Indicator::find($validated['indicator_id']);
            $validated['topic'] = 'Edukasi: ' . ($indicator ? $indicator->name : 'Indikator');
        } elseif (empty($validated['topic'])) {
            $validated['topic'] = 'Edukasi Perilaku Hidup Sehat';
        }

        $survey = Survey::query()
            ->where('id', $validated['survey_id'])
            ->where('surveyor_user_id', $request->user()->id)
            ->whereIn('status', ['SUBMITTED', 'APPROVED'])
            ->where(function ($sub) {
                $sub->whereHas('summary', fn ($sq) => $sq->where('is_iks_unhealthy', 1))
                    ->orWhereHas('indicatorSummaries', fn ($iq) => $iq->where('is_applicable', 1)->where('is_healthy', 0))
                    ->orWhereHas('answers', fn ($aq) => $aq->where('answer_text', 'N'));
            })
            ->first();

        if (! $survey) {
            throw new HttpException(403, 'Survey tidak berada dalam scope kader Anda atau tidak valid untuk intervensi.');
        }

        $alreadyIntervened = Intervention::query()
            ->where('survey_id', $survey->id)
            ->where('kader_id', $request->user()->id)
            ->exists();

        if ($alreadyIntervened) {
            throw new HttpException(422, 'Intervensi untuk survey ini sudah pernah dicatat.');
        }

        $status = $validated['status'] ?? (!empty($validated['next_visit_at']) ? 'SCHEDULED' : 'DONE');

        $intervention = Intervention::create([
            'id' => Str::uuid(),
            'survey_id' => $survey->id,
            'kader_id' => $request->user()->id,
            'indicator_id' => $validated['indicator_id'] ?? null,
            'topic' => $validated['topic'],
            'result' => $validated['result'],
            'follow_up' => $validated['follow_up'] ?? null,
            'next_visit_at' => ! empty($validated['next_visit_at']) ? date('Y-m-d H:i:s', strtotime($validated['next_visit_at'])) : null,
            'status' => $status,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Edukasi berhasil dicatat.',
            'data' => $intervention->load('indicator'),
        ], 201);
    }

    public function resolve(Request $request, $id)
    {
        $validated = $request->validate([
            'outcome_notes' => 'required|string',
            'resurvey_id' => 'nullable|uuid|exists:trx_surveys,id',
        ]);

        $intervention = Intervention::query()
            ->where('id', $id)
            ->where('kader_id', $request->user()->id)
            ->firstOrFail();

        $intervention->update([
            'status' => 'RESOLVED',
            'outcome_notes' => $validated['outcome_notes'],
            'resurvey_id' => $validated['resurvey_id'] ?? null,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Intervensi berhasil diselesaikan dan status diperbarui menjadi Teratasi (RESOLVED).',
            'data' => $intervention->load(['indicator', 'resurvey']),
        ]);
    }

    private function transformLogItem(Intervention $intervention): array
    {
        $survey = $intervention->survey;
        $respondent = $survey?->respondent;
        $household = $respondent?->household;
        $village = $household?->village;
        $district = $village?->district;

        return [
            'id' => $intervention->id,
            'surveyId' => $intervention->survey_id,
            'respondentName' => $respondent?->name ?? '-',
            'householdHead' => $household?->head_of_family_name ?? '-',
            'householdNo' => $household?->no_kk ?? '-',
            'districtName' => $district?->name ?? '-',
            'villageName' => $village?->name ?? '-',
            'puskesmasName' => ($village && $village->faskes->count() > 0) ? $village->faskes->first()->name : '-',
            'recordedBy' => $intervention->kader?->full_name ?? $intervention->kader?->name ?? '-',
            'indicatorId' => $intervention->indicator_id,
            'indicatorName' => $intervention->indicator?->name,
            'topic' => $intervention->topic,
            'result' => $intervention->result,
            'followUp' => $intervention->follow_up ?: '-',
            'status' => $intervention->status ?: $this->resolveInterventionProgressStatus($intervention),
            'outcomeNotes' => $intervention->outcome_notes,
            'resurveyId' => $intervention->resurvey_id,
            'createdAt' => $intervention->created_at,
            'updatedAt' => $intervention->updated_at,
            'nextVisitAt' => $intervention->next_visit_at,
        ];
    }

    private function resolveInterventionProgressStatus(Intervention $intervention): string
    {
        if ($intervention->status === 'RESOLVED') {
            return 'RESOLVED';
        }

        if ($intervention->next_visit_at && strtotime((string) $intervention->next_visit_at) < time()) {
            return 'OVERDUE';
        }

        if (! empty($intervention->result) && empty($intervention->next_visit_at)) {
            return 'DONE';
        }

        if (! empty($intervention->result)) {
            return 'ONGOING';
        }

        if (! empty($intervention->next_visit_at)) {
            return 'SCHEDULED';
        }

        return 'PENDING';
    }
}
