<?php

namespace App\Services;

use App\Models\District;
use App\Models\Indicator;
use App\Models\Period;
use App\Models\User;
use App\Models\Village;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class ReportMetricsService
{
    /**
     * Resolve target percentage for a given period or year.
     */
    public function resolveTarget(?int $periodId = null, ?string $year = null): int
    {
        $targetQuery = DB::table('mstr_yearly_targets as yt')
            ->join('mstr_periods as p', 'yt.period_id', '=', 'p.id');

        if ($periodId) {
            $targetQuery->where('p.id', $periodId);
        } elseif ($year) {
            $targetQuery->where('p.year', $year);
        } else {
            $targetQuery->where('p.is_active', true);
        }

        $val = $targetQuery->value('yt.target_value');
        return $val !== null ? (int) $val : 19;
    }

    /**
     * Resolve active or filtered Period.
     */
    public function resolvePeriod(?int $periodId = null, ?string $year = null): ?Period
    {
        $query = Period::query();
        if ($periodId) {
            return $query->where('id', $periodId)->first();
        } elseif ($year) {
            return $query->where('year', $year)->first();
        }

        return $query->where('is_active', true)->first() ?: Period::orderByDesc('year')->orderByDesc('id')->first();
    }

    /**
     * Get active master indicators with rule target ages for the period.
     */
    public function getMasterIndicators(?int $periodId = null): Collection
    {
        $period = $this->resolvePeriod($periodId);
        $pId = $period?->id;

        $indicators = Indicator::query()
            ->where('is_active', true)
            ->orderBy('id')
            ->get();

        $rules = DB::table('mstr_indicator_rules as r')
            ->join('mstr_scoring_configs as sc', 'r.scoring_config_id', '=', 'sc.id')
            ->when($pId, fn ($q) => $q->where('sc.period_id', $pId))
            ->select('r.indicator_id', DB::raw('MIN(r.target_min_age) as min_age'))
            ->groupBy('r.indicator_id')
            ->pluck('min_age', 'indicator_id');

        return $indicators->map(function ($ind) use ($rules) {
            $minAge = $rules->get($ind->id) ?? match ($ind->id) {
                1, 2 => 15,
                3, 4, 5, 6 => 10,
                default => 0,
            };

            $actionDesc = match ($ind->code) {
                'IND_BUAH_SAYUR' => 'konsumsi buah dan/atau sayur',
                'IND_AKTIVITAS_FISIK' => 'melakukan aktivitas fisik',
                'IND_CUCI_TANGAN' => 'mencuci tangan dengan benar',
                'IND_MEROKOK' => 'tidak merokok',
                'IND_TEKANAN_DARAH' => 'melakukan cek tekanan darah',
                'IND_GULA_DARAH' => 'melakukan cek gula darah',
                default => 'memenuhi ' . ($ind->short_name ?: $ind->name),
            };

            return [
                'id' => (int) $ind->id,
                'code' => $ind->code,
                'name' => $ind->name,
                'short_name' => $ind->short_name ?: $ind->name,
                'min_age' => (int) $minAge,
                'action_desc' => $actionDesc,
                'header_label' => "Jumlah Individu/Anggota Rumah Tangga (ART) umur ≥ {$minAge} tahun yang {$actionDesc}",
            ];
        });
    }

    /**
     * Get dynamic age brackets required by active indicators for reporting and export.
     */
    public function getAgeBrackets(Collection $indicators): Collection
    {
        $distinctAges = $indicators->pluck('min_age')
            ->filter(fn ($a) => $a > 0)
            ->unique()
            ->sort()
            ->values();

        if ($distinctAges->isEmpty()) {
            $distinctAges = collect([10, 15]);
        }

        return $distinctAges->map(function ($age) {
            return [
                'age' => (int) $age,
                'key' => "art_age_{$age}",
                'label' => "Jumlah Individu/ anggota rumah tangga umur ≥ {$age} tahun yang disurvei",
                'short_label' => "ART ≥ {$age} th",
            ];
        });
    }

    /**
     * Build base query for area records (PHS Kabupaten, IKS Wilayah, Laporan Desa)
     * Joining summary on BOTH puskesmas_id AND village_id to eliminate duplicate rows.
     */
    public function buildAreaQuery(User $user, array $filters = []): array
    {
        $rawPeriodId = $filters['periodId'] ?? ($filters['period'] ?? null);
        $explicitPeriodId = (!empty($rawPeriodId) && is_numeric($rawPeriodId)) ? (int) $rawPeriodId : null;
        $explicitYear = !empty($filters['year']) ? (string) $filters['year'] : null;

        $period = $this->resolvePeriod($explicitPeriodId, $explicitYear);
        $periodId = $period?->id;
        $targetValue = $this->resolveTarget($explicitPeriodId ?: $periodId, $explicitYear);

        $indicators = $this->getMasterIndicators($explicitPeriodId ?: $periodId);
        $ageBrackets = $this->getAgeBrackets($indicators);

        // 1. Resolve user scope
        $roleCode = strtolower((string) ($user->role?->code ?? ''));
        $scopedPuskesmasId = null;
        if ($roleCode === 'puskesmas' && $user->puskesmas_id) {
            $scopedPuskesmasId = $user->puskesmas_id;
        }

        $districtFilter = $filters['districtId'] ?? null;
        $puskesmasFilter = $scopedPuskesmasId ?: ($filters['puskesmasId'] ?? null);
        $villageFilter = $filters['villageId'] ?? null;
        $search = $filters['search'] ?? null;

        // 2. Build summary subquery for ART and individual health
        $summarySub = DB::table('summary_surveys')
            ->whereNotIn('status', ['DRAFT', 'VOID'])
            ->where('is_latest', 1);

        $hasCustomDateRange = !empty($filters['startDate']) || !empty($filters['endDate']);

        if ($explicitPeriodId) {
            $summarySub->where(function ($q) use ($explicitPeriodId, $period) {
                $q->where('period_id', $explicitPeriodId);
                if ($period && $period->year) {
                    $q->orWhere(function ($q2) use ($period) {
                        $q2->whereNull('period_id')
                           ->where('survey_year', $period->year);
                    });
                }
            });
        } elseif ($explicitYear) {
            $yearPeriodIds = DB::table('mstr_periods')->where('year', $explicitYear)->pluck('id')->all();
            $summarySub->where(function ($q) use ($explicitYear, $yearPeriodIds) {
                $q->where('survey_year', $explicitYear);
                if (!empty($yearPeriodIds)) {
                    $q->orWhereIn('period_id', $yearPeriodIds);
                }
            });
        } elseif (!$hasCustomDateRange && $periodId) {
            $summarySub->where(function ($q) use ($periodId, $period) {
                $q->where('period_id', $periodId);
                if ($period && $period->year) {
                    $q->orWhere(function ($q2) use ($period) {
                        $q2->whereNull('period_id')
                           ->where('survey_year', $period->year);
                    });
                }
            });
        }

        if (!empty($filters['startDate']) && !empty($filters['endDate'])) {
            $summarySub->whereBetween(DB::raw('DATE(submitted_at)'), [$filters['startDate'], $filters['endDate']]);
        } elseif (!empty($filters['startDate'])) {
            $summarySub->where(DB::raw('DATE(submitted_at)'), '>=', $filters['startDate']);
        } elseif (!empty($filters['endDate'])) {
            $summarySub->where(DB::raw('DATE(submitted_at)'), '<=', $filters['endDate']);
        }

        $legacyAges = [5, 10, 11, 15];
        $summarySelects = [
            'puskesmas_id',
            'village_id',
            DB::raw('COUNT(survey_id) as art_total'),
            DB::raw('SUM(IF(total_applicable > 0, 1, 0)) as applicable_individuals'),
            DB::raw('SUM(IF(total_applicable > 0 AND (is_healthy = 1 OR is_phs_healthy = 1), 1, 0)) as healthy_individuals'),
            DB::raw('SUM(IF(total_applicable > 0 AND (is_healthy = 0 AND is_phs_healthy = 0), 1, 0)) as unhealthy_individuals'),
        ];

        $handledKeys = [];
        foreach ($ageBrackets as $bracket) {
            $age = $bracket['age'];
            $key = $bracket['key'];
            $handledKeys[$key] = true;
            $summarySelects[] = DB::raw("SUM(IF(age_at_survey >= {$age}, 1, 0)) as {$key}");
        }

        foreach ($legacyAges as $lAge) {
            $lKey = "art_age_{$lAge}";
            if (!isset($handledKeys[$lKey])) {
                $handledKeys[$lKey] = true;
                $summarySelects[] = DB::raw("SUM(IF(age_at_survey >= {$lAge}, 1, 0)) as {$lKey}");
            }
        }

        $summarySub->select($summarySelects)->groupBy('puskesmas_id', 'village_id');

        // 3. Build summary indicators subquery for each indicator (only latest non-draft/non-void surveys)
        $indSelects = ['ssi.puskesmas_id', 'ssi.village_id'];
        foreach ($indicators as $ind) {
            $id = $ind['id'];
            $indSelects[] = DB::raw("SUM(IF(ssi.indicator_id = {$id} AND ssi.is_applicable = 1, 1, 0)) as ind_{$id}_target");
            $indSelects[] = DB::raw("SUM(IF(ssi.indicator_id = {$id} AND ssi.is_applicable = 1 AND ssi.is_healthy = 1, 1, 0)) as ind_{$id}_healthy");
        }

        $indSub = DB::table('summary_survey_indicators as ssi')
            ->join('summary_surveys as ss_latest', function ($join) {
                $join->on('ssi.survey_id', '=', 'ss_latest.survey_id')
                     ->where('ss_latest.is_latest', 1);
            })
            ->whereNotIn('ssi.status', ['DRAFT', 'VOID'])
            ->whereNotIn('ss_latest.status', ['DRAFT', 'VOID']);

        if ($explicitPeriodId) {
            $indSub->where(function ($q) use ($explicitPeriodId, $period) {
                $q->where('ssi.period_id', $explicitPeriodId);
                if ($period && $period->year) {
                    $q->orWhere(function ($q2) use ($period) {
                        $q2->whereNull('ssi.period_id')
                           ->where('ssi.survey_year', $period->year);
                    });
                }
            });
        } elseif ($explicitYear) {
            $yearPeriodIds = DB::table('mstr_periods')->where('year', $explicitYear)->pluck('id')->all();
            $indSub->where(function ($q) use ($explicitYear, $yearPeriodIds) {
                $q->where('ssi.survey_year', $explicitYear);
                if (!empty($yearPeriodIds)) {
                    $q->orWhereIn('ssi.period_id', $yearPeriodIds);
                }
            });
        } elseif (!$hasCustomDateRange && $periodId) {
            $indSub->where(function ($q) use ($periodId, $period) {
                $q->where('ssi.period_id', $periodId);
                if ($period && $period->year) {
                    $q->orWhere(function ($q2) use ($period) {
                        $q2->whereNull('ssi.period_id')
                           ->where('ssi.survey_year', $period->year);
                    });
                }
            });
        }

        if (!empty($filters['startDate']) && !empty($filters['endDate'])) {
            $indSub->whereBetween(DB::raw('DATE(ssi.submitted_at)'), [$filters['startDate'], $filters['endDate']]);
        } elseif (!empty($filters['startDate'])) {
            $indSub->where(DB::raw('DATE(ssi.submitted_at)'), '>=', $filters['startDate']);
        } elseif (!empty($filters['endDate'])) {
            $indSub->where(DB::raw('DATE(ssi.submitted_at)'), '<=', $filters['endDate']);
        }

        $indSub->select($indSelects)->groupBy('ssi.puskesmas_id', 'ssi.village_id');

        // 4. Base mapped pairs from mstr_faskes_villages
        $baseQuery = DB::table('mstr_faskes_villages as fv')
            ->join('mstr_faskes as f', 'fv.faskes_id', '=', 'f.id')
            ->join('reg_villages as v', 'fv.village_id', '=', 'v.id')
            ->join('reg_districts as d', 'v.district_id', '=', 'd.id')
            ->select([
                'fv.faskes_id as puskesmas_id',
                'fv.village_id',
                'v.district_id',
                'd.name as district_name',
                'f.name as puskesmas_name',
                'v.name as village_name',
            ]);

        // Also union pairs in summary_surveys that might not be in mstr_faskes_villages (e.g. unmapped kader)
        $summaryPairs = DB::table('summary_surveys as ss')
            ->join('mstr_faskes as f', 'ss.puskesmas_id', '=', 'f.id')
            ->join('reg_villages as v', 'ss.village_id', '=', 'v.id')
            ->join('reg_districts as d', 'v.district_id', '=', 'd.id')
            ->whereNotNull('ss.puskesmas_id')
            ->whereNotNull('ss.village_id')
            ->select([
                'ss.puskesmas_id',
                'ss.village_id',
                'v.district_id',
                'd.name as district_name',
                'f.name as puskesmas_name',
                'v.name as village_name',
            ])
            ->distinct();

        $allPairs = $baseQuery->union($summaryPairs);

        // 5. Main join
        $mainQuery = DB::table(DB::raw("({$allPairs->toSql()}) as base"))
            ->mergeBindings($baseQuery)
            ->mergeBindings($summaryPairs)
            ->leftJoinSub($summarySub, 'art', function ($join) {
                $join->on('base.puskesmas_id', '=', 'art.puskesmas_id')
                     ->on('base.village_id', '=', 'art.village_id');
            })
            ->leftJoinSub($indSub, 'ind', function ($join) {
                $join->on('base.puskesmas_id', '=', 'ind.puskesmas_id')
                     ->on('base.village_id', '=', 'ind.village_id');
            });

        if ($puskesmasFilter) {
            $mainQuery->where('base.puskesmas_id', $puskesmasFilter);
        }
        if ($districtFilter) {
            $mainQuery->where('base.district_id', $districtFilter);
        }
        if ($villageFilter) {
            $mainQuery->where('base.village_id', $villageFilter);
        }
        if ($search) {
            $mainQuery->where(function ($q) use ($search) {
                $q->where('base.district_name', 'like', "%{$search}%")
                  ->orWhere('base.puskesmas_name', 'like', "%{$search}%")
                  ->orWhere('base.village_name', 'like', "%{$search}%");
            });
        }

        $selectFields = [
            'base.puskesmas_id',
            'base.village_id',
            'base.district_id',
            'base.district_name',
            'base.puskesmas_name',
            'base.village_name',
            DB::raw('COALESCE(art.art_total, 0) as art_total'),
            DB::raw('COALESCE(art.applicable_individuals, 0) as applicable_individuals'),
            DB::raw('COALESCE(art.healthy_individuals, 0) as healthy_individuals'),
            DB::raw('COALESCE(art.unhealthy_individuals, 0) as unhealthy_individuals'),
        ];

        $handledSelectKeys = [];
        foreach ($ageBrackets as $bracket) {
            $key = $bracket['key'];
            $handledSelectKeys[$key] = true;
            $selectFields[] = DB::raw("COALESCE(art.{$key}, 0) as {$key}");
        }

        foreach ($legacyAges as $lAge) {
            $lKey = "art_age_{$lAge}";
            if (!isset($handledSelectKeys[$lKey])) {
                $handledSelectKeys[$lKey] = true;
                $selectFields[] = DB::raw("COALESCE(art.{$lKey}, 0) as {$lKey}");
            }
        }

        foreach ($indicators as $ind) {
            $id = $ind['id'];
            $selectFields[] = DB::raw("COALESCE(ind.ind_{$id}_target, 0) as ind_{$id}_target");
            $selectFields[] = DB::raw("COALESCE(ind.ind_{$id}_healthy, 0) as ind_{$id}_healthy");
        }

        $mainQuery->select($selectFields);

        return [
            'query' => $mainQuery,
            'period' => $period,
            'targetValue' => $targetValue,
            'indicators' => $indicators,
            'ageBrackets' => $ageBrackets,
        ];
    }

    /**
     * Map raw row to standard metrics object.
     */
    public function formatAreaRow($row, int $targetValue, Collection $indicators, ?Collection $ageBrackets = null): array
    {
        $ageBrackets = $ageBrackets ?: $this->getAgeBrackets($indicators);
        $artTotal = (int) $row->art_total;
        $applicable = (int) $row->applicable_individuals;
        $healthy = (int) $row->healthy_individuals;
        $unhealthy = $artTotal - $healthy;

        $iks = $applicable > 0 ? round(($healthy / $applicable) * 100, 2) : 0.0;

        if ($artTotal === 0 || $applicable === 0) {
            $status = 'NO_DATA';
            $statusLabel = 'Belum Ada Data';
            $statusTone = 'neutral';
        } elseif ($iks >= $targetValue) {
            $status = 'ACHIEVED';
            $statusLabel = 'Tercapai';
            $statusTone = 'success';
        } else {
            $status = 'NOT_ACHIEVED';
            $statusLabel = 'Belum Tercapai';
            $statusTone = 'danger';
        }

        // Dynamic age counts
        $ageCounts = [];
        foreach ($ageBrackets as $bracket) {
            $key = $bracket['key'];
            $ageCounts[$key] = (int) ($row->{$key} ?? 0);
        }

        // Indicator metrics
        $lowestPct = 101.0;
        $lowestIndicatorName = '-';
        $indicatorMetrics = [];

        foreach ($indicators as $ind) {
            $id = $ind['id'];
            $targetCol = "ind_{$id}_target";
            $healthyCol = "ind_{$id}_healthy";

            $n_i = (int) ($row->{$targetCol} ?? 0);
            $h_i = (int) ($row->{$healthyCol} ?? 0);
            $t_i = max(0, $n_i - $h_i);
            $pct_i = $n_i > 0 ? round(($h_i / $n_i) * 100, 1) : 0.0;

            if ($n_i > 0 && $pct_i < $lowestPct) {
                $lowestPct = $pct_i;
                $lowestIndicatorName = $ind['short_name'];
            }

            $indicatorMetrics[$ind['code']] = [
                'indicator_id' => $id,
                'code' => $ind['code'],
                'name' => $ind['name'],
                'short_name' => $ind['short_name'],
                'min_age' => $ind['min_age'],
                'header_label' => $ind['header_label'] ?? $ind['name'],
                'target_respondents' => $n_i,
                'healthy_count' => $h_i,
                'unhealthy_count' => $t_i,
                'healthy_pct' => $pct_i,
            ];
        }

        $formatted = [
            'id' => md5($row->puskesmas_id . '_' . $row->village_id),
            'districtId' => $row->district_id,
            'districtName' => $row->district_name,
            'puskesmasId' => $row->puskesmas_id,
            'puskesmasName' => $row->puskesmas_name,
            'villageId' => $row->village_id,
            'villageName' => $row->village_name,
            'artTotal' => $artTotal,
            'artAge5' => (int) ($row->art_age_5 ?? 0),
            'artAge10' => (int) ($row->art_age_10 ?? 0),
            'artAge11' => (int) ($row->art_age_11 ?? 0),
            'artAge15' => (int) ($row->art_age_15 ?? 0),
            'ageCounts' => $ageCounts,
            'applicableIndividuals' => $applicable,
            'healthyIndividuals' => $healthy,
            'unhealthyIndividuals' => $unhealthy,
            'iks' => $iks,
            'iksScore' => round($iks / 100, 4),
            'targetValue' => $targetValue,
            'status' => $status,
            'statusLabel' => $statusLabel,
            'statusTone' => $statusTone,
            'lowestIndicator' => $lowestIndicatorName,
            'lowestIndicatorPct' => $lowestPct <= 100 ? $lowestPct : null,
            'indicators' => $indicatorMetrics,
        ];

        foreach ($ageCounts as $k => $v) {
            $formatted[$k] = $v;
        }

        return $formatted;
    }

    /**
     * Laporan Capaian Desa (/puskesmas/reports/desa)
     */
    public function getDesaReport(User $user, array $filters = []): array
    {
        $built = $this->buildAreaQuery($user, $filters);
        $query = $built['query'];
        $targetValue = $built['targetValue'];
        $indicators = $built['indicators'];
        $ageBrackets = $built['ageBrackets'];

        $page = max(1, (int) ($filters['page'] ?? 1));
        $perPage = (int) ($filters['perPage'] ?? 10);

        // Sorting
        $sortBy = $filters['sortBy'] ?? 'village_name';
        $sortDir = strtolower($filters['sortDir'] ?? 'asc') === 'desc' ? 'desc' : 'asc';

        if ($sortBy === 'iks') {
            $query->orderBy(DB::raw('CASE WHEN COALESCE(art.applicable_individuals, 0) > 0 THEN (COALESCE(art.healthy_individuals, 0) / art.applicable_individuals) ELSE 0 END'), $sortDir);
        } elseif ($sortBy === 'artTotal') {
            $query->orderBy(DB::raw('COALESCE(art.art_total, 0)'), $sortDir);
        } else {
            $query->orderBy('base.village_name', $sortDir);
        }

        $allRows = $query->get();
        $formattedAll = $allRows->map(fn ($r) => $this->formatAreaRow($r, $targetValue, $indicators, $ageBrackets));

        // Filter by status if requested
        if (!empty($filters['status'])) {
            $filterStatus = strtoupper($filters['status']);
            $formattedAll = $formattedAll->filter(fn ($row) => $row['status'] === $filterStatus)->values();
        }

        $totalRecords = $formattedAll->count();
        $pagedRows = ($perPage === 999)
            ? $formattedAll
            : $formattedAll->slice(($page - 1) * $perPage, $perPage)->values();

        // Compute aggregated stats
        $totalVillages = $totalRecords;
        $surveyedVillages = $formattedAll->filter(fn ($r) => $r['artTotal'] > 0)->count();
        $totalRespondents = $formattedAll->sum('artTotal');
        $totalApplicable = $formattedAll->sum('applicableIndividuals');
        $totalHealthy = $formattedAll->sum('healthyIndividuals');
        $overallIks = $totalApplicable > 0 ? round(($totalHealthy / $totalApplicable) * 100, 1) : 0.0;

        $achievedCount = $formattedAll->filter(fn ($r) => $r['status'] === 'ACHIEVED')->count();
        $notAchievedCount = $formattedAll->filter(fn ($r) => $r['status'] === 'NOT_ACHIEVED')->count();
        $noDataCount = $formattedAll->filter(fn ($r) => $r['status'] === 'NO_DATA')->count();

        // Overall lowest indicator across all villages
        $overallIndicators = [];
        foreach ($indicators as $ind) {
            $targetSum = $formattedAll->sum(fn ($r) => $r['indicators'][$ind['code']]['target_respondents'] ?? 0);
            $healthySum = $formattedAll->sum(fn ($r) => $r['indicators'][$ind['code']]['healthy_count'] ?? 0);
            $pct = $targetSum > 0 ? round(($healthySum / $targetSum) * 100, 1) : 0.0;
            $overallIndicators[] = [
                'name' => $ind['name'],
                'short_name' => $ind['short_name'],
                'pct' => $pct,
                'target' => $targetSum,
                'healthy' => $healthySum,
            ];
        }
        usort($overallIndicators, fn ($a, $b) => $a['pct'] <=> $b['pct']);
        $lowestIndicator = $overallIndicators[0] ?? null;

        $strongest = $formattedAll->filter(fn ($r) => $r['artTotal'] > 0)->sortByDesc('iks')->first();
        $weakest = $formattedAll->filter(fn ($r) => $r['artTotal'] > 0)->sortBy('iks')->first();

        return [
            'data' => $pagedRows,
            'meta' => [
                'page' => $page,
                'perPage' => $perPage,
                'total' => $totalRecords,
                'totalPages' => $perPage > 0 ? (int) ceil($totalRecords / $perPage) : 1,
            ],
            'stats' => [
                'totalVillages' => $totalVillages,
                'surveyedVillages' => $surveyedVillages,
                'totalRespondents' => $totalRespondents,
                'totalApplicable' => $totalApplicable,
                'totalHealthy' => $totalHealthy,
                'overallIks' => $overallIks,
                'targetValue' => $targetValue,
                'achievedCount' => $achievedCount,
                'notAchievedCount' => $notAchievedCount,
                'noDataCount' => $noDataCount,
                'lowestIndicator' => $lowestIndicator ? $lowestIndicator['short_name'] : '-',
                'lowestIndicatorPct' => $lowestIndicator ? $lowestIndicator['pct'] : 0,
            ],
            'charts' => [
                'categories' => $formattedAll->take(15)->pluck('villageName')->all(),
                'healthyPct' => $formattedAll->take(15)->pluck('iks')->all(),
                'indicatorRanks' => $overallIndicators,
            ],
            'indicators' => $indicators,
            'ageBrackets' => $ageBrackets,
            'strongest' => $strongest,
            'weakest' => $weakest,
        ];
    }

    /**
     * Laporan IKS Wilayah (/admin/reports/iks-wilayah)
     */
    public function getIksWilayahReport(User $user, array $filters = []): array
    {
        $built = $this->buildAreaQuery($user, $filters);
        $query = $built['query'];
        $targetValue = $built['targetValue'];
        $indicators = $built['indicators'];
        $ageBrackets = $built['ageBrackets'];

        $level = $filters['level'] ?? 'village';
        $page = max(1, (int) ($filters['page'] ?? 1));
        $perPage = (int) ($filters['perPage'] ?? 10);

        // Sorting
        $sortBy = $filters['sortBy'] ?? 'iks';
        $sortDir = strtolower($filters['sortDir'] ?? 'desc') === 'asc' ? 'asc' : 'desc';

        if ($sortBy === 'iks') {
            $query->orderBy(DB::raw('CASE WHEN COALESCE(art.applicable_individuals, 0) > 0 THEN (COALESCE(art.healthy_individuals, 0) / art.applicable_individuals) ELSE 0 END'), $sortDir);
        } elseif ($sortBy === 'artTotal') {
            $query->orderBy(DB::raw('COALESCE(art.art_total, 0)'), $sortDir);
        } else {
            $query->orderBy('base.village_name', $sortDir);
        }

        $allRows = $query->get();
        $formattedAll = $allRows->map(fn ($r) => $this->formatAreaRow($r, $targetValue, $indicators, $ageBrackets));

        if (!empty($filters['rankingStatus'])) {
            $status = strtoupper($filters['rankingStatus']);
            $formattedAll = $formattedAll->filter(function ($row) use ($status) {
                if ($status === 'ACHIEVED') return $row['status'] === 'ACHIEVED';
                if ($status === 'NOT_ACHIEVED' || $status === 'PRIORITY') return $row['status'] === 'NOT_ACHIEVED';
                if ($status === 'NO_DATA' || $status === 'EMPTY') return $row['status'] === 'NO_DATA';
                return true;
            })->values();
        }

        $totalRecords = $formattedAll->count();
        $pagedRows = ($perPage === 999)
            ? $formattedAll
            : $formattedAll->slice(($page - 1) * $perPage, $perPage)->values();

        // Agregasi sejati (SUM / SUM, bukan rata-rata dari rata-rata)
        $totalRespondents = $formattedAll->sum('artTotal');
        $totalApplicable = $formattedAll->sum('applicableIndividuals');
        $totalHealthy = $formattedAll->sum('healthyIndividuals');
        $avgIks = $totalApplicable > 0 ? round(($totalHealthy / $totalApplicable) * 100, 2) : 0.0;

        $achievedCount = $formattedAll->filter(fn ($r) => $r['status'] === 'ACHIEVED')->count();
        $notAchievedCount = $formattedAll->filter(fn ($r) => $r['status'] === 'NOT_ACHIEVED')->count();
        $noDataCount = $formattedAll->filter(fn ($r) => $r['status'] === 'NO_DATA')->count();

        return [
            'data' => $pagedRows,
            'meta' => [
                'page' => $page,
                'perPage' => $perPage,
                'total' => $totalRecords,
                'totalPages' => $perPage > 0 ? (int) ceil($totalRecords / $perPage) : 1,
            ],
            'stats' => [
                'totalRecords' => $totalRecords,
                'avgIks' => number_format($avgIks, 2, '.', ''),
                'avgHealthy' => round($avgIks),
                'totalRespondents' => $totalRespondents,
                'achievedCount' => $achievedCount,
                'priorityCount' => $notAchievedCount,
                'noDataCount' => $noDataCount,
                'targetValue' => $targetValue,
            ],
            'indicators' => $indicators,
            'ageBrackets' => $ageBrackets,
        ];
    }

    /**
     * Rekap PHS Kabupaten (/admin/reports/phs-kabupaten)
     */
    public function getPhsKabupatenReport(User $user, array $filters = []): array
    {
        $built = $this->buildAreaQuery($user, $filters);
        $query = $built['query'];
        $targetValue = $built['targetValue'];
        $indicators = $built['indicators'];
        $ageBrackets = $built['ageBrackets'];

        $page = max(1, (int) ($filters['page'] ?? 1));
        $perPage = (int) ($filters['perPage'] ?? 10);

        $query->orderBy('base.district_name', 'asc')
              ->orderBy('base.puskesmas_name', 'asc')
              ->orderBy('base.village_name', 'asc');

        $allRows = $query->get();
        $formattedAll = $allRows->map(fn ($r) => $this->formatAreaRow($r, $targetValue, $indicators, $ageBrackets));

        if (!empty($filters['status'])) {
            $filterStatus = strtoupper($filters['status']);
            $formattedAll = $formattedAll->filter(fn ($row) => $row['status'] === $filterStatus)->values();
        }

        $totalRecords = $formattedAll->count();
        $pagedRows = ($perPage === 999)
            ? $formattedAll
            : $formattedAll->slice(($page - 1) * $perPage, $perPage)->values();

        // Calculate Kabupaten Total Row
        $totArt = $formattedAll->sum('artTotal');
        $totAge5 = $formattedAll->sum('artAge5');
        $totAge10 = $formattedAll->sum('artAge10');
        $totAge11 = $formattedAll->sum('artAge11');
        $totAge15 = $formattedAll->sum('artAge15');
        $totHealthy = $formattedAll->sum('healthyIndividuals');
        $totUnhealthy = $formattedAll->sum('unhealthyIndividuals');
        $totApplicable = $formattedAll->sum('applicableIndividuals');
        $overallIks = $totApplicable > 0 ? round(($totHealthy / $totApplicable) * 100, 2) : 0.0;

        $totAgeCounts = [];
        foreach ($ageBrackets as $bracket) {
            $key = $bracket['key'];
            $totAgeCounts[$key] = $formattedAll->sum($key);
        }

        $totIndicators = [];
        foreach ($indicators as $ind) {
            $targetSum = $formattedAll->sum(fn ($r) => $r['indicators'][$ind['code']]['target_respondents'] ?? 0);
            $healthySum = $formattedAll->sum(fn ($r) => $r['indicators'][$ind['code']]['healthy_count'] ?? 0);
            $pct = $targetSum > 0 ? round(($healthySum / $targetSum) * 100, 1) : 0.0;

            $totIndicators[$ind['code']] = [
                'target' => $targetSum,
                'healthy' => $healthySum,
                'pct' => $pct,
            ];
        }

        $districtTotalRow = array_merge([
            'villageName' => 'TOTAL KABUPATEN',
            'puskesmasName' => '-',
            'districtName' => 'KABUPATEN BANDUNG',
            'artTotal' => $totArt,
            'artAge5' => $totAge5,
            'artAge10' => $totAge10,
            'artAge11' => $totAge11,
            'artAge15' => $totAge15,
            'ageCounts' => $totAgeCounts,
            'healthyIndividuals' => $totHealthy,
            'unhealthyIndividuals' => $totUnhealthy,
            'iks' => $overallIks,
            'targetValue' => $targetValue,
            'indicators' => $totIndicators,
        ], $totAgeCounts);

        return [
            'data' => $pagedRows,
            'meta' => [
                'page' => $page,
                'perPage' => $perPage,
                'total' => $totalRecords,
                'totalPages' => $perPage > 0 ? (int) ceil($totalRecords / $perPage) : 1,
            ],
            'stats' => [
                'artTotal' => $totArt,
                'healthyIndividuals' => $totHealthy,
                'unhealthyIndividuals' => $totUnhealthy,
                'avgHealthyPct' => round($overallIks),
                'targetValue' => $targetValue,
                'totalDistricts' => $formattedAll->pluck('districtId')->filter()->unique()->count(),
                'totalPuskesmas' => $formattedAll->pluck('puskesmasId')->filter()->unique()->count(),
                'totalVillages' => $totalRecords,
            ],
            'indicators' => $indicators,
            'ageBrackets' => $ageBrackets,
            'districtTotalRow' => $districtTotalRow,
        ];
    }

    /**
     * Capaian Indikator Survey (/admin/reports/survey-indicators)
     */
    public function getSurveyIndicatorsReport(User $user, array $filters = []): array
    {
        $rawPeriodId = $filters['periodId'] ?? ($filters['period'] ?? null);
        $explicitPeriodId = (!empty($rawPeriodId) && is_numeric($rawPeriodId)) ? (int) $rawPeriodId : null;
        $explicitYear = !empty($filters['year']) ? (string) $filters['year'] : null;

        $period = $this->resolvePeriod($explicitPeriodId, $explicitYear);
        $periodId = $period?->id;
        $targetValue = $this->resolveTarget($explicitPeriodId ?: $periodId, $explicitYear);

        $indicators = $this->getMasterIndicators($explicitPeriodId ?: $periodId);

        // Resolve user scope
        $roleCode = strtolower((string) ($user->role?->code ?? ''));
        $scopedPuskesmasId = ($roleCode === 'puskesmas' && $user->puskesmas_id) ? $user->puskesmas_id : null;

        $districtFilter = $filters['districtId'] ?? null;
        $puskesmasFilter = $scopedPuskesmasId ?: ($filters['puskesmasId'] ?? null);
        $villageFilter = $filters['villageId'] ?? null;
        $indicatorFilter = $filters['indicatorId'] ?? $filters['indicator'] ?? null;
        $search = $filters['search'] ?? null;

        // Query summary_survey_indicators (only latest non-draft/non-void surveys)
        $query = DB::table('summary_survey_indicators as ssi')
            ->join('summary_surveys as ss_latest', function ($join) {
                $join->on('ssi.survey_id', '=', 'ss_latest.survey_id')
                     ->where('ss_latest.is_latest', 1);
            })
            ->whereNotIn('ssi.status', ['DRAFT', 'VOID'])
            ->whereNotIn('ss_latest.status', ['DRAFT', 'VOID'])
            ->where('ssi.is_applicable', 1);

        $hasCustomDateRange = !empty($filters['startDate']) || !empty($filters['endDate']);

        if ($explicitPeriodId) {
            $query->where(function ($q) use ($explicitPeriodId, $period) {
                $q->where('ssi.period_id', $explicitPeriodId);
                if ($period && $period->year) {
                    $q->orWhere(function ($q2) use ($period) {
                        $q2->whereNull('ssi.period_id')
                           ->where('ssi.survey_year', $period->year);
                    });
                }
            });
        } elseif ($explicitYear) {
            $yearPeriodIds = DB::table('mstr_periods')->where('year', $explicitYear)->pluck('id')->all();
            $query->where(function ($q) use ($explicitYear, $yearPeriodIds) {
                $q->where('ssi.survey_year', $explicitYear);
                if (!empty($yearPeriodIds)) {
                    $q->orWhereIn('ssi.period_id', $yearPeriodIds);
                }
            });
        } elseif (!$hasCustomDateRange && $periodId) {
            $query->where(function ($q) use ($periodId, $period) {
                $q->where('ssi.period_id', $periodId);
                if ($period && $period->year) {
                    $q->orWhere(function ($q2) use ($period) {
                        $q2->whereNull('ssi.period_id')
                           ->where('ssi.survey_year', $period->year);
                    });
                }
            });
        }

        if (!empty($filters['startDate']) && !empty($filters['endDate'])) {
            $query->whereBetween(DB::raw('DATE(ssi.submitted_at)'), [$filters['startDate'], $filters['endDate']]);
        } elseif (!empty($filters['startDate'])) {
            $query->where(DB::raw('DATE(ssi.submitted_at)'), '>=', $filters['startDate']);
        } elseif (!empty($filters['endDate'])) {
            $query->where(DB::raw('DATE(ssi.submitted_at)'), '<=', $filters['endDate']);
        }

        if ($puskesmasFilter) {
            $query->where('ssi.puskesmas_id', $puskesmasFilter);
        }
        if ($districtFilter) {
            $query->where('ssi.district_id', $districtFilter);
        }
        if ($villageFilter) {
            $query->where('ssi.village_id', $villageFilter);
        }

        // Indicator filter
        if ($indicatorFilter && $indicatorFilter !== 'all') {
            if (is_numeric($indicatorFilter)) {
                $query->where('ssi.indicator_id', (int) $indicatorFilter);
            } else {
                $query->where('ssi.indicator_name', 'like', "%{$indicatorFilter}%");
            }
        }

        $rows = $query->select([
            'ssi.indicator_id',
            'ssi.indicator_name',
            DB::raw('COUNT(*) as target_count'),
            DB::raw('SUM(IF(ssi.is_healthy = 1, 1, 0)) as healthy_count'),
        ])->groupBy('ssi.indicator_id', 'ssi.indicator_name')->get()->keyBy('indicator_id');

        $indicatorList = [];
        foreach ($indicators as $ind) {
            if ($indicatorFilter && $indicatorFilter !== 'all') {
                if (is_numeric($indicatorFilter) && (int) $indicatorFilter !== $ind['id']) {
                    continue;
                }
                if (!is_numeric($indicatorFilter) && stripos($ind['name'], $indicatorFilter) === false) {
                    continue;
                }
            }

            if ($search) {
                if (stripos($ind['name'], $search) === false && stripos($ind['short_name'], $search) === false) {
                    continue;
                }
            }

            $record = $rows->get($ind['id']);
            $targetCount = $record ? (int) $record->target_count : 0;
            $healthyCount = $record ? (int) $record->healthy_count : 0;
            $unhealthyCount = max(0, $targetCount - $healthyCount);
            $pct = $targetCount > 0 ? round(($healthyCount / $targetCount) * 100, 1) : 0.0;

            if ($targetCount === 0) {
                $status = 'NO_DATA';
                $statusLabel = 'Belum Ada Data';
                $statusTone = 'neutral';
            } elseif ($pct >= $targetValue) {
                $status = 'ACHIEVED';
                $statusLabel = 'Tercapai';
                $statusTone = 'success';
            } else {
                $status = 'NOT_ACHIEVED';
                $statusLabel = 'Perlu Pembinaan';
                $statusTone = 'danger';
            }

            $indicatorList[] = [
                'id' => $ind['id'],
                'indicatorId' => $ind['id'],
                'code' => $ind['code'],
                'name' => $ind['name'],
                'indicator' => $ind['name'],
                'shortName' => $ind['short_name'],
                'minAge' => $ind['min_age'],
                'targetAge' => ">= {$ind['min_age']} tahun",
                'targetRespondents' => $targetCount,
                'respondents' => $targetCount,
                'healthyCount' => $healthyCount,
                'unhealthyCount' => $unhealthyCount,
                'healthyPct' => $pct,
                'unhealthyPct' => $targetCount > 0 ? round(100 - $pct, 1) : 0.0,
                'targetValue' => $targetValue,
                'status' => $status,
                'statusLabel' => $statusLabel,
                'statusTone' => $statusTone,
            ];
        }

        $totalRespondents = array_sum(array_column($indicatorList, 'targetRespondents'));
        $totalHealthy = array_sum(array_column($indicatorList, 'healthyCount'));
        $avgHealthy = $totalRespondents > 0 ? round(($totalHealthy / $totalRespondents) * 100) : 0;

        return [
            'data' => $indicatorList,
            'meta' => [
                'total' => count($indicatorList),
            ],
            'stats' => [
                'totalRespondents' => $totalRespondents,
                'avgHealthy' => $avgHealthy,
                'indicatorsCount' => count($indicatorList),
                'targetValue' => $targetValue,
            ],
        ];
    }

    /**
     * Unified options for filters (restricted to Bandung Regency work area).
     */
    public function getOptions(User $user, array $filters = []): array
    {
        $roleCode = strtolower((string) ($user->role?->code ?? ''));
        $isPuskesmas = $roleCode === 'puskesmas' && $user->puskesmas_id;
        $puskesmasId = $isPuskesmas ? $user->puskesmas_id : ($filters['puskesmasId'] ?? null);
        $districtId = $filters['districtId'] ?? null;

        // Years
        $years = DB::table('mstr_periods')
            ->select('year')
            ->distinct()
            ->orderBy('year', 'desc')
            ->pluck('year');
        $curYear = date('Y');
        if (!$years->contains($curYear)) {
            $years->prepend($curYear);
        }

        // Periods
        $periods = Period::select('id as value', 'name as label', 'year')
            ->orderBy('start_date', 'desc')
            ->get();

        // Districts (restricted to districts in mstr_faskes_villages)
        $districtIds = DB::table('mstr_faskes_villages as fv')
            ->join('reg_villages as v', 'fv.village_id', '=', 'v.id')
            ->distinct()
            ->pluck('v.district_id');

        $districtsQuery = DB::table('reg_districts')
            ->whereIn('id', $districtIds)
            ->select('id', 'name')
            ->orderBy('name');

        if ($isPuskesmas) {
            $faskes = DB::table('mstr_faskes')->where('id', $puskesmasId)->first();
            if ($faskes && $faskes->district_id) {
                $districtsQuery->where('id', $faskes->district_id);
            }
        }
        $districts = $districtsQuery->get();

        // Puskesmas
        $puskesmasQuery = DB::table('mstr_faskes')
            ->select('id', 'district_id as districtId', 'name')
            ->where('is_active', true)
            ->orderBy('name');

        if ($isPuskesmas) {
            $puskesmasQuery->where('id', $puskesmasId);
        } elseif ($districtId) {
            $puskesmasQuery->where('district_id', $districtId);
        }
        $puskesmas = $puskesmasQuery->get();

        // Villages
        $villagesQuery = DB::table('reg_villages as v')
            ->join('mstr_faskes_villages as fv', 'v.id', '=', 'fv.village_id')
            ->select('v.id', 'v.district_id as districtId', 'fv.faskes_id as puskesmasId', 'v.name')
            ->distinct()
            ->orderBy('v.name');

        if ($puskesmasId) {
            $villagesQuery->where('fv.faskes_id', $puskesmasId);
        } elseif ($districtId) {
            $villagesQuery->where('v.district_id', $districtId);
        }
        $villages = $villagesQuery->get();

        // Indicators
        $indicators = Indicator::where('is_active', true)
            ->select('id as value', 'name as label')
            ->orderBy('id')
            ->get();

        return [
            'years' => $years,
            'periods' => $periods,
            'districts' => $districts,
            'puskesmas' => $puskesmas,
            'villages' => $villages,
            'indicators' => $indicators,
            'targetValue' => $this->resolveTarget(!empty($filters['periodId']) ? (int) $filters['periodId'] : null),
        ];
    }
}
