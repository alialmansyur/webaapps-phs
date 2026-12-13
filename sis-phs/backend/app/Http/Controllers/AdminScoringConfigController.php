<?php

namespace App\Http\Controllers;

use App\Models\IndicatorRule;
use App\Models\Period;
use App\Models\ScoringConfig;
use App\Models\ScoringTier;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AdminScoringConfigController extends Controller
{
    public function index(Request $request)
    {
        $query = ScoringConfig::with(['period', 'tiers'])->withCount(['rules', 'tiers']);

        if ($search = $request->input('search')) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('formula_type', 'like', "%{$search}%")
                  ->orWhere('description', 'like', "%{$search}%");
            });
        }

        if ($periodId = $request->input('periodId')) {
            $query->where('period_id', $periodId);
        }

        if ($formulaType = $request->input('formulaType')) {
            $query->where('formula_type', $formulaType);
        }

        if ($request->has('isActive')) {
            $query->where('is_active', filter_var($request->input('isActive'), FILTER_VALIDATE_BOOLEAN));
        }

        $perPage = $request->input('perPage', 10);
        $configs = $query->latest()->paginate($perPage);

        // Stats summary for frontend dashboard
        $totalConfigs = ScoringConfig::count();
        $activeConfig = ScoringConfig::where('is_active', true)->with('period')->first();
        $formulaCounts = ScoringConfig::select('formula_type', DB::raw('count(*) as count'))
            ->groupBy('formula_type')
            ->pluck('count', 'formula_type')
            ->toArray();

        return response()->json([
            'meta' => [
                'current_page' => $configs->currentPage(),
                'per_page' => $configs->perPage(),
                'total' => $configs->total(),
                'last_page' => $configs->lastPage(),
            ],
            'data' => $configs->items(),
            'stats' => [
                'total' => $totalConfigs,
                'active' => $activeConfig ? [
                    'id' => $activeConfig->id,
                    'name' => $activeConfig->name,
                    'formula_type' => $activeConfig->formula_type,
                    'period' => $activeConfig->period?->year,
                ] : null,
                'formula_types' => $formulaCounts,
            ],
        ]);
    }

    public function show($id)
    {
        $config = ScoringConfig::with([
            'period',
            'rules.indicator',
            'rules.question',
            'tiers' => function ($q) {
                $q->orderBy('min_score', 'desc');
            },
        ])->findOrFail($id);

        return response()->json($config);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'period_id' => 'required|exists:mstr_periods,id',
            'name' => 'required|string|max:150',
            'formula_type' => 'required|in:UNWEIGHTED_RATIO,WEIGHTED_SCORE,ALL_OR_NOTHING',
            'description' => 'nullable|string',
            'is_active' => 'boolean',
        ]);

        $isActive = $validated['is_active'] ?? false;

        DB::beginTransaction();
        try {
            if ($isActive) {
                // Deactivate other configs for this period
                ScoringConfig::where('period_id', $validated['period_id'])->update(['is_active' => false]);
            }

            $config = ScoringConfig::create([
                'period_id' => $validated['period_id'],
                'name' => $validated['name'],
                'formula_type' => $validated['formula_type'],
                'description' => $validated['description'] ?? null,
                'is_active' => $isActive,
            ]);

            DB::commit();
            return response()->json(['message' => 'Konfigurasi scoring berhasil dibuat.', 'data' => $config], 201);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json(['message' => 'Gagal membuat konfigurasi: ' . $e->getMessage()], 500);
        }
    }

    public function update(Request $request, $id)
    {
        $config = ScoringConfig::findOrFail($id);

        $validated = $request->validate([
            'period_id' => 'sometimes|exists:mstr_periods,id',
            'name' => 'sometimes|string|max:150',
            'formula_type' => 'sometimes|in:UNWEIGHTED_RATIO,WEIGHTED_SCORE,ALL_OR_NOTHING',
            'description' => 'nullable|string',
            'is_active' => 'boolean',
        ]);

        DB::beginTransaction();
        try {
            if (!empty($validated['is_active']) && $validated['is_active']) {
                $periodId = $validated['period_id'] ?? $config->period_id;
                ScoringConfig::where('period_id', $periodId)->where('id', '!=', $config->id)->update(['is_active' => false]);
            }

            $config->update($validated);
            DB::commit();

            return response()->json(['message' => 'Konfigurasi scoring berhasil diperbarui.', 'data' => $config]);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json(['message' => 'Gagal memperbarui konfigurasi: ' . $e->getMessage()], 500);
        }
    }

    public function destroy($id)
    {
        $config = ScoringConfig::findOrFail($id);
        $config->delete();

        return response()->json(['message' => 'Konfigurasi scoring berhasil dihapus.']);
    }

    // Rules management
    public function storeRule(Request $request, $configId)
    {
        $config = ScoringConfig::findOrFail($configId);

        $validated = $request->validate([
            'indicator_id' => 'required|exists:mstr_indicators,id',
            'question_id' => 'required|exists:mstr_questions,id',
            'passing_values' => 'required|array|min:1',
            'passing_values.*' => 'required|string',
            'weight' => 'nullable|numeric|min:0',
            'target_min_age' => 'nullable|integer|min:0',
            'target_max_age' => 'nullable|integer|min:0',
            'target_gender' => 'nullable|in:ALL,L,P',
        ]);

        $rule = IndicatorRule::create([
            'scoring_config_id' => $config->id,
            'indicator_id' => $validated['indicator_id'],
            'question_id' => $validated['question_id'],
            'passing_values' => $validated['passing_values'],
            'weight' => $validated['weight'] ?? 1.0,
            'target_min_age' => $validated['target_min_age'] ?? 0,
            'target_max_age' => $validated['target_max_age'] ?? null,
            'target_gender' => $validated['target_gender'] ?? 'ALL',
        ]);

        return response()->json(['message' => 'Aturan indikator berhasil ditambahkan.', 'data' => $rule->load(['indicator', 'question'])], 201);
    }

    public function updateRule(Request $request, $ruleId)
    {
        $rule = IndicatorRule::findOrFail($ruleId);

        $validated = $request->validate([
            'indicator_id' => 'sometimes|exists:mstr_indicators,id',
            'question_id' => 'sometimes|exists:mstr_questions,id',
            'passing_values' => 'sometimes|array|min:1',
            'weight' => 'nullable|numeric|min:0',
            'target_min_age' => 'nullable|integer|min:0',
            'target_max_age' => 'nullable|integer|min:0',
            'target_gender' => 'nullable|in:ALL,L,P',
        ]);

        $rule->update($validated);

        return response()->json(['message' => 'Aturan indikator berhasil diperbarui.', 'data' => $rule->load(['indicator', 'question'])]);
    }

    public function destroyRule($ruleId)
    {
        $rule = IndicatorRule::findOrFail($ruleId);
        $rule->delete();

        return response()->json(['message' => 'Aturan indikator berhasil dihapus.']);
    }

    // Tiers management
    public function storeTier(Request $request, $configId)
    {
        $config = ScoringConfig::findOrFail($configId);

        $validated = $request->validate([
            'tier_code' => 'required|string|max:50',
            'tier_label' => 'required|string|max:100',
            'min_score' => 'required|numeric|min:0|max:1',
            'max_score' => 'required|numeric|min:0|max:1|gte:min_score',
            'color_hex' => 'nullable|string|max:20',
            'badge_tone' => 'nullable|string|max:50',
            'badge_class' => 'nullable|string|max:50',
            'needs_intervention' => 'nullable|boolean',
        ]);

        $tier = ScoringTier::create([
            'scoring_config_id' => $config->id,
            'tier_code' => strtoupper(trim($validated['tier_code'])),
            'tier_label' => trim($validated['tier_label']),
            'min_score' => $validated['min_score'],
            'max_score' => $validated['max_score'],
            'color_hex' => $validated['color_hex'] ?? '#10b981',
            'badge_tone' => $validated['badge_tone'] ?? $validated['badge_class'] ?? 'badge-success',
            'needs_intervention' => filter_var($validated['needs_intervention'] ?? false, FILTER_VALIDATE_BOOLEAN),
        ]);

        return response()->json(['message' => 'Klasifikasi tier berhasil ditambahkan.', 'data' => $tier], 201);
    }

    public function updateTier(Request $request, $tierId)
    {
        $tier = ScoringTier::findOrFail($tierId);

        $validated = $request->validate([
            'tier_code' => 'sometimes|string|max:50',
            'tier_label' => 'sometimes|string|max:100',
            'min_score' => 'sometimes|numeric|min:0|max:1',
            'max_score' => 'sometimes|numeric|min:0|max:1',
            'color_hex' => 'nullable|string|max:20',
            'badge_tone' => 'nullable|string|max:50',
            'badge_class' => 'nullable|string|max:50',
            'needs_intervention' => 'nullable|boolean',
        ]);

        if (isset($validated['tier_code'])) {
            $validated['tier_code'] = strtoupper(trim($validated['tier_code']));
        }
        if (isset($validated['badge_class']) && !isset($validated['badge_tone'])) {
            $validated['badge_tone'] = $validated['badge_class'];
            unset($validated['badge_class']);
        }

        $tier->update($validated);

        return response()->json(['message' => 'Klasifikasi tier berhasil diperbarui.', 'data' => $tier]);
    }

    public function destroyTier($tierId)
    {
        $tier = ScoringTier::findOrFail($tierId);
        $tier->delete();

        return response()->json(['message' => 'Klasifikasi tier berhasil dihapus.']);
    }
}
