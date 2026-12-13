<?php

namespace App\Http\Controllers;

use App\Services\ReportMetricsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminReportPhsKabupatenController extends Controller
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

        $result = $this->metricsService->getPhsKabupatenReport($user, $filters);

        // Map data to match exact FE properties
        $mappedData = collect($result['data'])->map(function ($item) {
            $inds = $item['indicators'] ?? [];
            return array_merge($item, [
                'fruitVegetableHealthy' => $inds['IND_BUAH_SAYUR']['healthy_count'] ?? 0,
                'fruitVegetableTarget' => $inds['IND_BUAH_SAYUR']['target_respondents'] ?? 0,
                'fruitVegetablePct' => $inds['IND_BUAH_SAYUR']['healthy_pct'] ?? 0,

                'physicalActivityHealthy' => $inds['IND_AKTIVITAS_FISIK']['healthy_count'] ?? 0,
                'physicalActivityTarget' => $inds['IND_AKTIVITAS_FISIK']['target_respondents'] ?? 0,
                'physicalActivityPct' => $inds['IND_AKTIVITAS_FISIK']['healthy_pct'] ?? 0,

                'handWashingHealthy' => $inds['IND_CUCI_TANGAN']['healthy_count'] ?? 0,
                'handWashingTarget' => $inds['IND_CUCI_TANGAN']['target_respondents'] ?? 0,
                'handWashingPct' => $inds['IND_CUCI_TANGAN']['healthy_pct'] ?? 0,

                'noSmokingHealthy' => $inds['IND_MEROKOK']['healthy_count'] ?? 0,
                'noSmokingTarget' => $inds['IND_MEROKOK']['target_respondents'] ?? 0,
                'noSmokingPct' => $inds['IND_MEROKOK']['healthy_pct'] ?? 0,

                'bloodPressureCheckHealthy' => $inds['IND_TEKANAN_DARAH']['healthy_count'] ?? 0,
                'bloodPressureCheckTarget' => $inds['IND_TEKANAN_DARAH']['target_respondents'] ?? 0,
                'bloodPressureCheckPct' => $inds['IND_TEKANAN_DARAH']['healthy_pct'] ?? 0,

                'bloodSugarCheckHealthy' => $inds['IND_GULA_DARAH']['healthy_count'] ?? 0,
                'bloodSugarCheckTarget' => $inds['IND_GULA_DARAH']['target_respondents'] ?? 0,
                'bloodSugarCheckPct' => $inds['IND_GULA_DARAH']['healthy_pct'] ?? 0,
            ]);
        })->values()->all();

        return response()->json([
            'data' => $mappedData,
            'meta' => $result['meta'],
            'stats' => $result['stats'],
            'indicators' => $result['indicators'],
            'ageBrackets' => $result['ageBrackets'],
            'districtTotalRow' => $result['districtTotalRow'],
        ]);
    }

    public function stats(Request $request): JsonResponse
    {
        $user = $request->user();
        $filters = $request->query();

        $result = $this->metricsService->getPhsKabupatenReport($user, $filters);

        return response()->json($result['stats']);
    }
}
