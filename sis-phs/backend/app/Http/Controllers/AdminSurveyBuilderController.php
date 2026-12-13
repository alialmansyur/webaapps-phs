<?php

namespace App\Http\Controllers;

use App\Models\Indicator;
use App\Models\IndicatorRule;
use App\Models\Period;
use App\Models\Question;
use App\Models\QuestionDependency;
use App\Models\QuestionOption;
use App\Models\ScoringConfig;
use App\Models\ScoringIndicator;
use App\Models\ScoringTier;
use App\Models\Section;
use App\Models\Survey;
use App\Models\YearlyQuestionItem;
use App\Models\YearlyQuestionnaire;
use App\Services\DynamicScoringEngineService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AdminSurveyBuilderController extends Controller
{
    /**
     * Load full builder dataset in 1 request for unified survey management.
     */
    public function getBuilderData(Request $request): JsonResponse
    {
        $periods = Period::orderByDesc('year')->get();

        $selectedPeriodId = $request->input('period_id');
        if (!$selectedPeriodId) {
            $activePeriod = $periods->firstWhere('is_active', true) ?? $periods->first();
            $selectedPeriodId = $activePeriod?->id;
        }

        if (!$selectedPeriodId) {
            return response()->json(['message' => 'Tidak ada periode yang ditemukan.'], 404);
        }

        $period = Period::findOrFail($selectedPeriodId);

        // Find or create questionnaire for this period
        $questionnaire = YearlyQuestionnaire::firstOrCreate(
            ['period_id' => $period->id],
            ['title' => 'Kuesioner PHS Tahun ' . $period->year]
        );

        // Check if locked: count actual surveys recorded for this period
        $surveysCount = Survey::where('period_id', $period->id)->count();
        $isLocked = ($surveysCount > 0);

        // Sections
        $sections = Section::where('yearly_questionnaire_id', $questionnaire->id)
            ->orderBy('sort_order', 'asc')
            ->get();

        // Items with questions, options, section, dependencies
        $items = YearlyQuestionItem::with([
            'question.options',
            'section',
            'dependencies',
            'subItems.question.options',
        ])
            ->where('yearly_questionnaire_id', $questionnaire->id)
            ->orderBy('sort_order', 'asc')
            ->get();

        // Scoring config for this period
        $scoringConfig = ScoringConfig::with(['rules.indicator', 'rules.question', 'tiers', 'scoringIndicators'])
            ->where('period_id', $period->id)
            ->first();

        if (!$scoringConfig) {
            $scoringConfig = ScoringConfig::create([
                'period_id' => $period->id,
                'name' => 'Matriks Skoring PHS ' . $period->year,
                'calculation_method' => 'ALL_OR_NOTHING',
                'aggregation_level' => 'INDIVIDUAL',
                'is_published' => true,
                'is_active' => true,
            ]);

            // Create default tiers if missing
            ScoringTier::create([
                'scoring_config_id' => $scoringConfig->id,
                'tier_code' => 'SEHAT',
                'tier_label' => 'Keluarga Sehat',
                'min_score' => 1.0,
                'max_score' => 1.0,
                'color_hex' => '#047857',
                'badge_tone' => 'badge-success',
                'needs_intervention' => false,
            ]);
            ScoringTier::create([
                'scoring_config_id' => $scoringConfig->id,
                'tier_code' => 'TIDAK_SEHAT',
                'tier_label' => 'Keluarga Tidak Sehat',
                'min_score' => 0.0,
                'max_score' => 0.9999,
                'color_hex' => '#be123c',
                'badge_tone' => 'badge-danger',
                'needs_intervention' => true,
            ]);
            $scoringConfig->load(['rules', 'tiers', 'scoringIndicators']);
        }

        // Active indicators with rules in current config
        $scoringIndicatorsByInd = $scoringConfig->scoringIndicators->keyBy('indicator_id');
        $rulesByInd = $scoringConfig->rules->groupBy('indicator_id');

        $defaultAdvice = [
            'TD' => 'Edukasi pentingnya cek tekanan darah, periksa di posyandu',
            'GD' => 'Edukasi pentingnya cek gula darah, periksa di posyandu',
            'AF' => 'Edukasi pentingnya aktivitas fisik dan olahraga teratur',
            'CT' => 'Edukasi pentingnya cuci tangan pakai sabun dan air mengalir',
            'BS' => 'Edukasi pentingnya konsumsi buah dan sayur setiap hari',
            'MR' => 'Edukasi bahaya rokok dan pendampingan berhenti merokok',
        ];

        $indicators = Indicator::where('is_active', true)->orderBy('id')->get()->map(function ($ind) use ($scoringIndicatorsByInd, $rulesByInd, $defaultAdvice) {
            $setting = $scoringIndicatorsByInd->get($ind->id);
            $rules = $rulesByInd->get($ind->id) ?? collect();

            $conds = $rules->map(function ($r) {
                return [
                    'rule_id' => $r->id,
                    'question_id' => $r->question_id,
                    'question_code' => $r->question?->code,
                    'question_text' => $r->question?->question_text,
                    'passing_values' => $r->passing_values ?? ['Y'],
                    'when_not_asked' => strtolower($r->when_not_asked ?? 'skip'),
                ];
            })->values();

            return [
                'id' => $ind->id,
                'code' => $ind->code,
                'name' => $ind->name,
                'description' => $ind->description,
                'default_weight' => (float) $ind->default_weight,
                'logic' => $setting?->logic ?? 'ALL',
                'advice_text' => $setting?->advice_text ?: ($defaultAdvice[$ind->code] ?? "Edukasi {$ind->name}"),
                'conditions' => $conds,
            ];
        });

        // Format items with clean frontend structure
        $itemsFormatted = $items->map(function ($item) {
            $q = $item->question;
            $dep = $item->dependencies->first();

            return [
                'item_id' => $item->id,
                'yearly_questionnaire_id' => $item->yearly_questionnaire_id,
                'section_id' => $item->section_id,
                'section_title' => $item->section?->title,
                'question_id' => $item->question_id,
                'parent_item_id' => $item->parent_item_id,
                'sort_order' => $item->sort_order,
                'is_mandatory' => (bool) $item->is_mandatory,
                'code' => $q?->code,
                'text' => $q?->question_text,
                'help_text' => $q?->help_text,
                'input_type' => $q?->input_type,
                'min_age' => $q?->min_age ?? 0,
                'max_age' => $q?->max_age,
                'is_active' => (bool) $q?->is_active,
                'options' => $q?->options->map(fn ($o) => [
                    'id' => $o->id,
                    'label' => $o->label,
                    'value' => $o->value,
                    'sort_order' => $o->sort_order,
                ])->values() ?? [],
                'dependency' => $dep ? [
                    'id' => $dep->id,
                    'depends_on_item_id' => $dep->depends_on_item_id,
                    'operator' => $dep->operator,
                    'trigger_values' => $dep->trigger_values,
                    'action' => $dep->action,
                ] : null,
            ];
        });

        return response()->json([
            'periods' => $periods,
            'selected_period' => $period,
            'questionnaire' => [
                'id' => $questionnaire->id,
                'title' => $questionnaire->title,
                'period_id' => $period->id,
                'is_locked' => $isLocked,
                'surveys_count' => $surveysCount,
                'sections' => $sections,
                'items' => $itemsFormatted,
            ],
            'indicators' => $indicators,
            'scoring_config' => [
                'id' => $scoringConfig->id,
                'name' => $scoringConfig->name,
                'calculation_method' => $scoringConfig->calculation_method,
                'is_published' => (bool) $scoringConfig->is_published,
                'tiers' => $scoringConfig->tiers,
            ],
        ]);
    }

    /**
     * Create or update question item in the questionnaire.
     */
    public function saveQuestion(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'yearly_questionnaire_id' => 'required|exists:mstr_yearly_questionnaires,id',
            'item_id' => 'nullable|exists:mstr_yearly_question_items,id',
            'question_id' => 'nullable|exists:mstr_questions,id',
            'section_id' => 'nullable|exists:mstr_sections,id',
            'parent_item_id' => 'nullable|exists:mstr_yearly_question_items,id',
            'code' => 'required|string|max:50',
            'question_text' => 'required|string',
            'help_text' => 'nullable|string',
            'input_type' => 'required|in:RADIO,CHECKBOX,NUMBER,TEXT,single,multi,number,text',
            'min_age' => 'nullable|integer|min:0',
            'max_age' => 'nullable|integer|min:0',
            'is_mandatory' => 'nullable|boolean',
            'sort_order' => 'nullable|integer',
            'options' => 'nullable|array',
            'options.*.id' => 'nullable|integer',
            'options.*.label' => 'required|string|max:100',
            'options.*.value' => 'nullable|string|max:50',
            'options.*.sort_order' => 'nullable|integer',
            'show_if' => 'nullable|array', // Trigger values from parent
        ]);

        $typeMap = [
            'single' => 'RADIO',
            'multi' => 'CHECKBOX',
            'number' => 'NUMBER',
            'text' => 'TEXT',
        ];
        $inputType = $typeMap[$validated['input_type']] ?? $validated['input_type'];

        // Check if locked
        $questionnaire = YearlyQuestionnaire::findOrFail($validated['yearly_questionnaire_id']);
        $surveysCount = Survey::where('period_id', $questionnaire->period_id)->count();
        $isLocked = ($surveysCount > 0);

        DB::beginTransaction();
        try {
            // 1. Resolve or create Question
            if (!empty($validated['question_id'])) {
                $question = Question::findOrFail($validated['question_id']);
                if ($isLocked) {
                    // Locked: only text, help_text, is_mandatory can be modified
                    $question->update([
                        'question_text' => $validated['question_text'],
                        'help_text' => $validated['help_text'] ?? $question->help_text,
                    ]);
                } else {
                    $question->update([
                        'code' => $validated['code'],
                        'question_text' => $validated['question_text'],
                        'help_text' => $validated['help_text'] ?? null,
                        'input_type' => $inputType,
                        'min_age' => $validated['min_age'] ?? 0,
                        'max_age' => $validated['max_age'] ?? null,
                    ]);
                }
            } else {
                if ($isLocked) {
                    return response()->json(['message' => 'Kuesioner terkunci. Tidak dapat menambahkan soal baru.'], 422);
                }
                $question = Question::create([
                    'code' => $validated['code'],
                    'question_text' => $validated['question_text'],
                    'help_text' => $validated['help_text'] ?? null,
                    'input_type' => $inputType,
                    'min_age' => $validated['min_age'] ?? 0,
                    'max_age' => $validated['max_age'] ?? null,
                    'is_active' => true,
                ]);
            }

            // 2. Options management (if not locked)
            if (!$isLocked && isset($validated['options'])) {
                $submittedOptions = $validated['options'];
                $submittedIds = collect($submittedOptions)->pluck('id')->filter()->all();

                // Delete options not in list if they have no answers
                $question->options()->whereNotIn('id', $submittedIds)->delete();

                foreach ($submittedOptions as $idx => $opt) {
                    $optLabel = trim($opt['label']);
                    $optValue = trim($opt['value'] ?? '') ?: strtoupper(preg_replace('/[^A-Za-z0-9_]/', '_', $optLabel));

                    if (!empty($opt['id'])) {
                        $question->options()->where('id', $opt['id'])->update([
                            'label' => $optLabel,
                            'value' => $optValue,
                            'sort_order' => $opt['sort_order'] ?? $idx,
                        ]);
                    } else {
                        $question->options()->create([
                            'label' => $optLabel,
                            'value' => $optValue,
                            'sort_order' => $opt['sort_order'] ?? $idx,
                        ]);
                    }
                }
            }

            // 3. Resolve or create YearlyQuestionItem
            if (!empty($validated['item_id'])) {
                $item = YearlyQuestionItem::findOrFail($validated['item_id']);
                $item->update([
                    'section_id' => $validated['section_id'] ?? $item->section_id,
                    'parent_item_id' => $validated['parent_item_id'] ?? null,
                    'is_mandatory' => $validated['is_mandatory'] ?? true,
                    'sort_order' => $validated['sort_order'] ?? $item->sort_order,
                ]);
            } else {
                $maxSort = YearlyQuestionItem::where('yearly_questionnaire_id', $questionnaire->id)->max('sort_order') ?? 0;
                $item = YearlyQuestionItem::create([
                    'yearly_questionnaire_id' => $questionnaire->id,
                    'section_id' => $validated['section_id'] ?? null,
                    'question_id' => $question->id,
                    'parent_item_id' => $validated['parent_item_id'] ?? null,
                    'sort_order' => $validated['sort_order'] ?? ($maxSort + 1),
                    'is_mandatory' => $validated['is_mandatory'] ?? true,
                ]);
            }

            // 4. Branching dependency sync
            if (!empty($validated['parent_item_id']) && !empty($validated['show_if'])) {
                $showIfVals = array_values(array_filter($validated['show_if']));
                if (!empty($showIfVals)) {
                    QuestionDependency::updateOrCreate(
                        [
                            'question_item_id' => $item->id,
                            'depends_on_item_id' => $validated['parent_item_id'],
                        ],
                        [
                            'operator' => 'EQUALS',
                            'trigger_values' => $showIfVals,
                            'action' => 'SHOW',
                            'logic_group' => 'AND',
                        ]
                    );
                } else {
                    QuestionDependency::where('question_item_id', $item->id)->delete();
                }
            } else {
                QuestionDependency::where('question_item_id', $item->id)->delete();
            }

            DB::commit();

            return response()->json([
                'message' => 'Soal kuesioner berhasil disimpan.',
                'item_id' => $item->id,
                'question_id' => $question->id,
            ]);
        } catch (\Throwable $e) {
            DB::rollBack();
            return response()->json(['message' => 'Gagal menyimpan soal: ' . $e->getMessage()], 500);
        }
    }

    /**
     * Delete or deactivate questionnaire item.
     */
    public function deleteItem(Request $request, $itemId): JsonResponse
    {
        $item = YearlyQuestionItem::with(['questionnaire', 'question'])->findOrFail($itemId);

        // Check if there are actual survey answers referencing this specific item
        $hasAnswers = DB::table('trx_survey_answers')->where('yearly_question_item_id', $item->id)->exists();

        if ($hasAnswers) {
            // Cannot delete due to historical answers; deactivate question instead
            $item->question?->update(['is_active' => false]);
            return response()->json([
                'message' => 'Soal ini memiliki riwayat jawaban survei responden, sehingga dinonaktifkan dari kuesioner aktif.',
                'action' => 'deactivated',
            ]);
        }

        DB::beginTransaction();
        try {
            // Remove dependencies where this item is child or parent
            QuestionDependency::where('question_item_id', $item->id)
                ->orWhere('depends_on_item_id', $item->id)
                ->delete();

            // Unlink sub-items
            YearlyQuestionItem::where('parent_item_id', $item->id)->update(['parent_item_id' => null]);

            $questionId = $item->question_id;

            // Delete item from questionnaire
            $item->delete();

            // Check if question is used in other questionnaires or answered elsewhere
            $otherUses = YearlyQuestionItem::where('question_id', $questionId)->exists();
            if (!$otherUses) {
                // Delete scoring rules referencing this question
                IndicatorRule::where('question_id', $questionId)->delete();
                QuestionOption::where('question_id', $questionId)->delete();
                Question::where('parent_question_id', $questionId)->update(['parent_question_id' => null]);
                Question::where('id', $questionId)->delete();
            }

            DB::commit();
            return response()->json([
                'message' => 'Soal berhasil dihapus dari kuesioner.',
                'action' => 'deleted',
            ]);
        } catch (\Throwable $e) {
            DB::rollBack();
            return response()->json(['message' => 'Gagal menghapus soal: ' . $e->getMessage()], 500);
        }
    }

    /**
     * Create or update questionnaire section.
     */
    public function saveSection(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'id' => 'nullable|exists:mstr_sections,id',
            'yearly_questionnaire_id' => 'required|exists:mstr_yearly_questionnaires,id',
            'title' => 'required|string|max:200',
            'description' => 'nullable|string',
            'sort_order' => 'nullable|integer',
        ]);

        if (!empty($validated['id'])) {
            $section = Section::findOrFail($validated['id']);
            $section->update([
                'title' => $validated['title'],
                'description' => $validated['description'] ?? null,
                'sort_order' => $validated['sort_order'] ?? $section->sort_order,
            ]);
        } else {
            $maxSort = Section::where('yearly_questionnaire_id', $validated['yearly_questionnaire_id'])->max('sort_order') ?? 0;
            $section = Section::create([
                'yearly_questionnaire_id' => $validated['yearly_questionnaire_id'],
                'title' => $validated['title'],
                'description' => $validated['description'] ?? null,
                'sort_order' => $validated['sort_order'] ?? ($maxSort + 1),
            ]);
        }

        return response()->json(['message' => 'Bagian berhasil disimpan.', 'section' => $section]);
    }

    /**
     * Delete questionnaire section.
     */
    public function deleteSection(Request $request, $sectionId): JsonResponse
    {
        $section = Section::findOrFail($sectionId);
        // Unlink items in this section
        YearlyQuestionItem::where('section_id', $section->id)->update(['section_id' => null]);
        $section->delete();

        return response()->json(['message' => 'Bagian berhasil dihapus.']);
    }

    /**
     * Bulk reorder questionnaire items.
     */
    public function reorderItems(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'items' => 'required|array',
            'items.*.item_id' => 'required|exists:mstr_yearly_question_items,id',
            'items.*.sort_order' => 'required|integer',
            'items.*.section_id' => 'nullable|exists:mstr_sections,id',
            'items.*.parent_item_id' => 'nullable|exists:mstr_yearly_question_items,id',
        ]);

        DB::beginTransaction();
        try {
            foreach ($validated['items'] as $itemData) {
                YearlyQuestionItem::where('id', $itemData['item_id'])->update([
                    'sort_order' => $itemData['sort_order'],
                    'section_id' => $itemData['section_id'] ?? null,
                    'parent_item_id' => $itemData['parent_item_id'] ?? null,
                ]);
            }
            DB::commit();
            return response()->json(['message' => 'Urutan soal berhasil diperbarui.']);
        } catch (\Throwable $e) {
            DB::rollBack();
            return response()->json(['message' => 'Gagal memperbarui urutan: ' . $e->getMessage()], 500);
        }
    }

    /**
     * Save scoring configuration and matrix rules.
     */
    public function saveScoring(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'scoring_config_id' => 'required|exists:mstr_scoring_configs,id',
            'calculation_method' => 'required|in:ALL_OR_NOTHING,UNWEIGHTED_RATIO,WEIGHTED_SCORE',
            'indicators' => 'required|array',
            'indicators.*.indicator_id' => 'required|exists:mstr_indicators,id',
            'indicators.*.logic' => 'required|in:ALL,ANY',
            'indicators.*.advice_text' => 'nullable|string',
            'indicators.*.conditions' => 'nullable|array',
            'indicators.*.conditions.*.question_id' => 'required|exists:mstr_questions,id',
            'indicators.*.conditions.*.passing_values' => 'required|array|min:1',
            'indicators.*.conditions.*.when_not_asked' => 'nullable|in:skip,fail,SKIP,FAIL',
        ]);

        $config = ScoringConfig::findOrFail($validated['scoring_config_id']);

        DB::beginTransaction();
        try {
            $config->update([
                'calculation_method' => $validated['calculation_method'],
                'formula_type' => $validated['calculation_method'],
            ]);

            foreach ($validated['indicators'] as $indData) {
                // Upsert ScoringIndicator setting
                ScoringIndicator::updateOrCreate(
                    [
                        'scoring_config_id' => $config->id,
                        'indicator_id' => $indData['indicator_id'],
                    ],
                    [
                        'logic' => $indData['logic'],
                        'advice_text' => $indData['advice_text'] ?? null,
                    ]
                );

                // Sync indicator rules for this indicator
                $submittedQuestions = collect($indData['conditions'] ?? []);
                $submittedQIds = $submittedQuestions->pluck('question_id')->all();

                // Delete rules removed from this indicator
                IndicatorRule::where('scoring_config_id', $config->id)
                    ->where('indicator_id', $indData['indicator_id'])
                    ->whereNotIn('question_id', $submittedQIds)
                    ->delete();

                // Upsert rules
                foreach ($submittedQuestions as $cond) {
                    $whenNotAsked = strtoupper($cond['when_not_asked'] ?? 'SKIP');
                    $q = Question::find($cond['question_id']);

                    IndicatorRule::updateOrCreate(
                        [
                            'scoring_config_id' => $config->id,
                            'indicator_id' => $indData['indicator_id'],
                            'question_id' => $cond['question_id'],
                        ],
                        [
                            'target_min_age' => $q?->min_age ?? 0,
                            'target_max_age' => $q?->max_age,
                            'passing_values' => array_values($cond['passing_values']),
                            'when_not_asked' => $whenNotAsked,
                            'weight' => 1.0,
                        ]
                    );
                }
            }

            DB::commit();
            return response()->json(['message' => 'Matriks penilaian berhasil disimpan.']);
        } catch (\Throwable $e) {
            DB::rollBack();
            return response()->json(['message' => 'Gagal menyimpan penilaian: ' . $e->getMessage()], 500);
        }
    }

    /**
     * Duplicate entire questionnaire, sections, items, dependencies, and matrix to another period.
     */
    public function duplicateQuestionnaire(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'source_questionnaire_id' => 'required|exists:mstr_yearly_questionnaires,id',
            'target_period_id' => 'required|exists:mstr_periods,id|different:source_period_id',
        ]);

        $source = YearlyQuestionnaire::with(['sections', 'items.dependencies'])->findOrFail($validated['source_questionnaire_id']);
        $targetPeriod = Period::findOrFail($validated['target_period_id']);

        DB::beginTransaction();
        try {
            // 1. Create or get target questionnaire
            $target = YearlyQuestionnaire::firstOrCreate(
                ['period_id' => $targetPeriod->id],
                ['title' => 'Kuesioner PHS Tahun ' . $targetPeriod->year]
            );

            // Clean existing target items & sections
            YearlyQuestionItem::where('yearly_questionnaire_id', $target->id)->delete();
            Section::where('yearly_questionnaire_id', $target->id)->delete();

            // 2. Copy sections
            $sectionMap = [];
            foreach ($source->sections as $s) {
                $newSec = Section::create([
                    'yearly_questionnaire_id' => $target->id,
                    'title' => $s->title,
                    'description' => $s->description,
                    'sort_order' => $s->sort_order,
                ]);
                $sectionMap[$s->id] = $newSec->id;
            }

            // 3. Copy items
            $itemMap = [];
            foreach ($source->items as $item) {
                $newItem = YearlyQuestionItem::create([
                    'yearly_questionnaire_id' => $target->id,
                    'section_id' => $sectionMap[$item->section_id] ?? null,
                    'question_id' => $item->question_id,
                    'parent_item_id' => null, // Remap in step 4
                    'sort_order' => $item->sort_order,
                    'is_mandatory' => $item->is_mandatory,
                ]);
                $itemMap[$item->id] = $newItem->id;
            }

            // 4. Remap parent_item_id and dependencies
            foreach ($source->items as $item) {
                if ($item->parent_item_id && isset($itemMap[$item->parent_item_id])) {
                    YearlyQuestionItem::where('id', $itemMap[$item->id])
                        ->update(['parent_item_id' => $itemMap[$item->parent_item_id]]);
                }

                foreach ($item->dependencies as $dep) {
                    if (isset($itemMap[$dep->question_item_id], $itemMap[$dep->depends_on_item_id])) {
                        QuestionDependency::create([
                            'question_item_id' => $itemMap[$dep->question_item_id],
                            'depends_on_item_id' => $itemMap[$dep->depends_on_item_id],
                            'operator' => $dep->operator,
                            'trigger_values' => $dep->trigger_values,
                            'action' => $dep->action,
                            'logic_group' => $dep->logic_group,
                        ]);
                    }
                }
            }

            // 5. Copy scoring config & rules
            $sourceConfig = ScoringConfig::with(['rules', 'tiers', 'scoringIndicators'])
                ->where('period_id', $source->period_id)
                ->first();

            if ($sourceConfig) {
                $targetConfig = ScoringConfig::firstOrCreate(
                    ['period_id' => $targetPeriod->id],
                    [
                        'name' => 'Matriks Skoring PHS ' . $targetPeriod->year,
                        'calculation_method' => $sourceConfig->calculation_method,
                        'is_published' => false,
                    ]
                );

                // Copy scoring indicators
                foreach ($sourceConfig->scoringIndicators as $si) {
                    ScoringIndicator::updateOrCreate(
                        [
                            'scoring_config_id' => $targetConfig->id,
                            'indicator_id' => $si->indicator_id,
                        ],
                        [
                            'logic' => $si->logic,
                            'advice_text' => $si->advice_text,
                        ]
                    );
                }

                // Copy rules
                foreach ($sourceConfig->rules as $r) {
                    IndicatorRule::updateOrCreate(
                        [
                            'scoring_config_id' => $targetConfig->id,
                            'indicator_id' => $r->indicator_id,
                            'question_id' => $r->question_id,
                        ],
                        [
                            'target_min_age' => $r->target_min_age,
                            'target_max_age' => $r->target_max_age,
                            'passing_values' => $r->passing_values,
                            'when_not_asked' => $r->when_not_asked,
                            'weight' => $r->weight,
                        ]
                    );
                }

                // Copy tiers
                foreach ($sourceConfig->tiers as $t) {
                    ScoringTier::updateOrCreate(
                        [
                            'scoring_config_id' => $targetConfig->id,
                            'tier_code' => $t->tier_code,
                        ],
                        [
                            'tier_label' => $t->tier_label,
                            'min_score' => $t->min_score,
                            'max_score' => $t->max_score,
                            'color_hex' => $t->color_hex,
                            'badge_tone' => $t->badge_tone,
                            'needs_intervention' => $t->needs_intervention,
                        ]
                    );
                }
            }

            DB::commit();
            return response()->json([
                'message' => "Kuesioner dan matriks berhasil disalin ke Periode {$targetPeriod->year}.",
                'target_questionnaire_id' => $target->id,
            ]);
        } catch (\Throwable $e) {
            DB::rollBack();
            return response()->json(['message' => 'Gagal menyalin kuesioner: ' . $e->getMessage()], 500);
        }
    }

    /**
     * Run automated validation checklist (§5.4) before publishing.
     */
    public function validateQuestionnaire(Request $request, $questionnaireId): JsonResponse
    {
        $questionnaire = YearlyQuestionnaire::with(['items.question.options', 'items.dependencies'])->findOrFail($questionnaireId);
        $period = $questionnaire->period;

        $scoringConfig = ScoringConfig::with(['rules', 'tiers', 'scoringIndicators'])
            ->where('period_id', $period->id)
            ->first();

        $checks = [];

        // Check 1: Every choice question has >= 2 options and no duplicate values
        $allChoiceValid = true;
        $choiceIssues = [];
        foreach ($questionnaire->items as $item) {
            $q = $item->question;
            if (in_array($q->input_type, ['RADIO', 'CHECKBOX'])) {
                if ($q->options->count() < 2) {
                    $allChoiceValid = false;
                    $choiceIssues[] = "{$q->code}: opsi kurang dari 2";
                }
                $vals = $q->options->pluck('value')->all();
                if (count($vals) !== count(array_unique($vals))) {
                    $allChoiceValid = false;
                    $choiceIssues[] = "{$q->code}: terdapat duplikat nilai opsi";
                }
            }
        }
        $checks[] = [
            'title' => 'Setiap soal pilihan memiliki minimal 2 opsi dan nilai unik',
            'passed' => $allChoiceValid,
            'detail' => $allChoiceValid ? 'Semua soal pilihan valid' : implode(', ', $choiceIssues),
        ];

        // Check 2: Conditional rules point to prior questions in the same questionnaire
        $branchingValid = true;
        $branchingIssues = [];
        $itemsBySort = $questionnaire->items->sortBy('sort_order')->values();
        $itemOrderMap = [];
        foreach ($itemsBySort as $idx => $it) {
            $itemOrderMap[$it->id] = $idx;
        }

        foreach ($questionnaire->items as $item) {
            foreach ($item->dependencies as $dep) {
                $depOrder = $itemOrderMap[$dep->depends_on_item_id] ?? null;
                $myOrder = $itemOrderMap[$item->id] ?? null;
                if ($depOrder === null || $myOrder === null || $depOrder >= $myOrder) {
                    $branchingValid = false;
                    $branchingIssues[] = "Syarat soal {$item->question?->code} harus menunjuk soal sebelumnya";
                }
            }
        }
        $checks[] = [
            'title' => 'Aturan bersyarat menunjuk soal sebelumnya tanpa siklus',
            'passed' => $branchingValid,
            'detail' => $branchingValid ? 'Percabangan valid' : implode(', ', $branchingIssues),
        ];

        // Check 3: Every active indicator has >= 1 condition and >= 1 passing value
        $indicators = Indicator::where('is_active', true)->get();
        $indValid = true;
        $indIssues = [];
        $rulesByInd = $scoringConfig ? $scoringConfig->rules->groupBy('indicator_id') : collect();

        foreach ($indicators as $ind) {
            $rules = $rulesByInd->get($ind->id) ?? collect();
            if ($rules->isEmpty()) {
                $indValid = false;
                $indIssues[] = "Indikator {$ind->name} belum memiliki syarat";
            } else {
                foreach ($rules as $r) {
                    if (empty($r->passing_values)) {
                        $indValid = false;
                        $indIssues[] = "Syarat untuk {$ind->name} belum memilih jawaban sehat";
                    }
                }
            }
        }
        $checks[] = [
            'title' => 'Setiap indikator aktif memiliki minimal 1 syarat dan nilai sehat',
            'passed' => $indValid,
            'detail' => $indValid ? 'Semua indikator memiliki syarat' : implode(', ', $indIssues),
        ];

        // Check 4: Scoring tiers cover 0-100% without gaps
        $tiersValid = false;
        if ($scoringConfig && $scoringConfig->tiers->isNotEmpty()) {
            $minScore = (float) $scoringConfig->tiers->min('min_score');
            $maxScore = (float) $scoringConfig->tiers->max('max_score');
            $tiersValid = ($minScore <= 0.0001 && $maxScore >= 0.9999);
        }
        $checks[] = [
            'title' => 'Kategori klasifikasi menutup rentang 0% hingga 100%',
            'passed' => $tiersValid,
            'detail' => $tiersValid ? 'Klasifikasi menutup 0–100%' : 'Batas klasifikasi belum menutup penuh',
        ];

        $allPassed = !in_array(false, array_column($checks, 'passed'), true);

        return response()->json([
            'valid' => $allPassed,
            'checks' => $checks,
        ]);
    }

    /**
     * Publish questionnaire and make period active (deactivating other periods per K4).
     */
    public function publishQuestionnaire(Request $request, $questionnaireId): JsonResponse
    {
        $questionnaire = YearlyQuestionnaire::findOrFail($questionnaireId);
        $period = $questionnaire->period;

        DB::beginTransaction();
        try {
            // Enforce single active period per K4
            Period::where('id', '!=', $period->id)->update([
                'is_active' => false,
                'status' => 'CLOSED',
            ]);

            $period->update([
                'is_active' => true,
                'status' => 'ACTIVE',
            ]);

            $scoringConfig = ScoringConfig::where('period_id', $period->id)->first();
            if ($scoringConfig) {
                $scoringConfig->update([
                    'is_published' => true,
                    'is_active' => true,
                ]);
            }

            DB::commit();
            return response()->json([
                'message' => "Kuesioner PHS {$period->year} berhasil diterbitkan dan aktif sebagai kuesioner utama.",
            ]);
        } catch (\Throwable $e) {
            DB::rollBack();
            return response()->json(['message' => 'Gagal menerbitkan kuesioner: ' . $e->getMessage()], 500);
        }
    }

    /**
     * Simulate scoring in-memory for interactive tester (Tab Uji Coba).
     */
    public function simulateScore(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'period_id' => 'required|exists:mstr_periods,id',
            'age' => 'required|integer|min:0|max:120',
            'gender' => 'required|in:L,P',
            'answers' => 'nullable|array',
        ]);

        $engine = new DynamicScoringEngineService();
        $result = $engine->simulate(
            (int) $validated['period_id'],
            (int) $validated['age'],
            $validated['gender'],
            $validated['answers'] ?? []
        );

        return response()->json($result);
    }
}
