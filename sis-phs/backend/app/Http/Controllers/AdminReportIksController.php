<?php

namespace App\Http\Controllers;

use App\Services\ReportMetricsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminReportIksController extends Controller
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

        $result = $this->metricsService->getIksWilayahReport($user, $filters);

        // Map for frontend backwards compatibility
        $mappedData = collect($result['data'])->map(function ($item) {
            $status = $item['status'];
            $rankingStatus = match ($status) {
                'NO_DATA' => 'empty',
                'ACHIEVED' => 'excellent',
                'NOT_ACHIEVED' => 'priority',
                default => 'empty',
            };

            return array_merge($item, [
                'year' => date('Y'),
                'period' => 'semester-1',
                'surveyedFamilies' => $item['artTotal'],
                'validatedFamilies' => $item['artTotal'],
                'healthyFamilies' => $item['healthyIndividuals'],
                'unhealthyFamilies' => $item['unhealthyIndividuals'],
                'avgIks' => (float) round($item['iks'] / 100, 4),
                'healthyFamilyPct' => round($item['iks']),
                'unhealthyPct' => $item['artTotal'] > 0 ? max(0, 100 - round($item['iks'])) : 0,
                'backlog' => 0,
                'rankingStatus' => $rankingStatus,
            ]);
        })->values()->all();

        return response()->json([
            'data' => $mappedData,
            'meta' => $result['meta'],
            'stats' => $result['stats'],
        ]);
    }

    public function stats(Request $request): JsonResponse
    {
        $user = $request->user();
        $filters = $request->query();

        $result = $this->metricsService->getIksWilayahReport($user, $filters);

        return response()->json($result['stats']);
    }
}
