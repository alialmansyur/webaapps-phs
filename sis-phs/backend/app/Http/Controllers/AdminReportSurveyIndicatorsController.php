<?php

namespace App\Http\Controllers;

use App\Services\ReportMetricsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminReportSurveyIndicatorsController extends Controller
{
    public function __construct(
        protected ReportMetricsService $metricsService
    ) {}

    public function options(Request $request): JsonResponse
    {
        $user = $request->user();
        $filters = $request->query();

        $options = $this->metricsService->getOptions($user, $filters);

        return response()->json($options);
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $filters = $request->query();

        $result = $this->metricsService->getSurveyIndicatorsReport($user, $filters);

        $perPage = (int) $request->query('perPage', 10);
        $page = max(1, (int) $request->query('page', 1));
        $all = collect($result['data']);
        $total = $all->count();

        $paged = ($perPage === 999)
            ? $all->values()->all()
            : $all->slice(($page - 1) * $perPage, $perPage)->values()->all();

        return response()->json([
            'data' => $paged,
            'meta' => [
                'page' => $page,
                'perPage' => $perPage,
                'total' => $total,
                'totalPages' => $perPage > 0 ? (int) ceil($total / $perPage) : 1,
                'from' => $total === 0 ? 0 : ($page - 1) * $perPage + 1,
                'to' => $total === 0 ? 0 : min($page * $perPage, $total),
            ],
            'stats' => $result['stats'],
        ]);
    }

    public function stats(Request $request): JsonResponse
    {
        $user = $request->user();
        $filters = $request->query();

        $result = $this->metricsService->getSurveyIndicatorsReport($user, $filters);
        $items = collect($result['data']);

        $lowest = $items->where('targetRespondents', '>', 0)->sortBy('healthyPct')->first();

        $stats = [
            'indicators' => $items->count(),
            'respondents' => (int) $result['stats']['totalRespondents'],
            'avgHealthy' => (int) $result['stats']['avgHealthy'],
            'targetValue' => (int) $result['stats']['targetValue'],
            'lowestIndicator' => $lowest ? $lowest['shortName'] . ' (' . $lowest['healthyPct'] . '%)' : '-',
            'lowestIndicatorName' => $lowest ? $lowest['shortName'] : '-',
            'lowestIndicatorPct' => $lowest ? $lowest['healthyPct'] : 0,
            'belowTargetCount' => $items->where('healthyPct', '<', (int) $result['stats']['targetValue'])->count(),
            'pending' => 0,
            'chartData' => $items->map(fn ($item) => [
                'indicator' => $item['shortName'],
                'healthyPct' => $item['healthyPct'],
                'unhealthyPct' => $item['unhealthyPct'],
            ])->values()->all(),
        ];

        return response()->json($stats);
    }
}
