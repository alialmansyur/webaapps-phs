<?php

namespace App\Http\Controllers;

use App\Services\ReportMetricsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PuskesmasReportDesaController extends Controller
{
    public function __construct(
        protected ReportMetricsService $metricsService
    ) {}

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $filters = $request->query();

        $result = $this->metricsService->getDesaReport($user, $filters);

        return response()->json($result);
    }

    public function stats(Request $request): JsonResponse
    {
        $user = $request->user();
        $filters = $request->query();

        $result = $this->metricsService->getDesaReport($user, $filters);

        return response()->json($result['stats']);
    }

    public function options(Request $request): JsonResponse
    {
        $user = $request->user();
        $filters = $request->query();

        $result = $this->metricsService->getOptions($user, $filters);

        return response()->json($result);
    }
}
