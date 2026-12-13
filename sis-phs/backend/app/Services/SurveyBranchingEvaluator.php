<?php

namespace App\Services;

use App\Models\YearlyQuestionItem;
use App\Models\YearlyQuestionnaire;
use App\Models\IndicatorRule;
use App\Models\QuestionDependency;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SurveyBranchingEvaluator
{
    /**
     * Validate responses against active questionnaire, branching conditions, age filters, and valid options.
     * Returns sanitized responses array or throws ValidationException.
     *
     * @param int $questionnaireId
     * @param int $age
     * @param string|null $gender
     * @param array $responses Array of ['question_item_id' => ..., 'answer' => ...]
     * @return array Sanitized responses containing only valid answers for visible, active items
     * @throws ValidationException
     */
    public static function validateAndFilter(int $questionnaireId, int $age, ?string $gender, array $responses): array
    {
        $evaluator = new self();
        return $evaluator->evaluate($questionnaireId, $age, $gender, $responses);
    }

    public function evaluate(int $questionnaireId, int $age, ?string $gender, array $responses): array
    {
        // 1. Fetch active items for questionnaire
        $items = YearlyQuestionItem::with([
            'question' => function ($q) {
                $q->where('is_active', true);
            },
            'question.options',
            'dependencies.dependsOnItem.question',
        ])
        ->whereHas('question', function ($q) {
            $q->where('is_active', true);
        })
        ->where('yearly_questionnaire_id', $questionnaireId)
        ->orderBy('sort_order')
        ->get();

        if ($items->isEmpty()) {
            throw ValidationException::withMessages([
                'questionnaire_id' => ['Kuesioner tidak memiliki item pertanyaan aktif.'],
            ]);
        }

        // Map responses by question_item_id
        $rawAnswersByItemId = [];
        foreach ($responses as $resp) {
            if (isset($resp['question_item_id'])) {
                $rawAnswersByItemId[(int) $resp['question_item_id']] = trim((string) ($resp['answer'] ?? ''));
            }
        }

        $itemsById = $items->keyBy('id');
        $visibleItemIds = [];
        $sanitizedResponses = [];
        $errors = [];

        // 2. Determine visibility for each item in sort order
        foreach ($items as $item) {
            $q = $item->question;
            if (!$q) {
                continue;
            }

            // Check age bounds
            if ($age < $q->min_age) {
                continue; // hidden due to age
            }
            if ($q->max_age !== null && $q->max_age > 0 && $age > $q->max_age) {
                continue; // hidden due to age
            }

            // Check branching dependencies
            $isVisible = $this->evaluateItemDependencies($item, $rawAnswersByItemId, $itemsById);
            if (!$isVisible) {
                continue; // question is hidden by branching
            }

            $visibleItemIds[] = $item->id;
            $providedAnswer = $rawAnswersByItemId[$item->id] ?? null;

            // Check mandatory
            if ($item->is_mandatory && ($providedAnswer === null || $providedAnswer === '')) {
                $errors["responses.{$item->id}"] = ["Pertanyaan '{$q->question_text}' wajib dijawab."];
                continue;
            }

            if ($providedAnswer !== null && $providedAnswer !== '') {
                // If question has options, validate option value
                $optionId = null;
                if ($q->options && $q->options->isNotEmpty()) {
                    $matchingOption = $q->options->first(function ($opt) use ($providedAnswer) {
                        return strtoupper(trim((string) $opt->value)) === strtoupper(trim($providedAnswer))
                            || (string) $opt->id === (string) $providedAnswer;
                    });

                    if (!$matchingOption) {
                        $errors["responses.{$item->id}"] = ["Pilihan jawaban tidak valid untuk pertanyaan '{$q->question_text}'."];
                        continue;
                    }

                    $optionId = $matchingOption->id;
                    $providedAnswer = $matchingOption->value;
                }

                $sanitizedResponses[] = [
                    'question_item_id' => $item->id,
                    'question_id' => $q->id,
                    'answer' => $providedAnswer,
                    'answer_option_id' => $optionId,
                ];
            }
        }

        if (!empty($errors)) {
            throw ValidationException::withMessages($errors);
        }

        return $sanitizedResponses;
    }

    /**
     * Evaluate question dependencies based on current answers.
     */
    public function evaluateItemDependencies(YearlyQuestionItem $item, array $answersByItemId, Collection $itemsById): bool
    {
        $deps = $item->dependencies;
        if ($deps->isEmpty()) {
            return true;
        }

        $results = [];
        foreach ($deps as $dep) {
            $parentItem = $itemsById->get($dep->depends_on_item_id);
            if (!$parentItem) {
                $results[] = true;
                continue;
            }

            $parentAnswer = $answersByItemId[$parentItem->id] ?? null;
            if ($parentAnswer === null || $parentAnswer === '') {
                $results[] = ($dep->action !== 'SHOW');
                continue;
            }

            $triggerValues = is_array($dep->trigger_values)
                ? array_map(fn($v) => strtoupper(trim((string) $v)), $dep->trigger_values)
                : [strtoupper(trim((string) $dep->trigger_values))];

            $normalizedAnswer = strtoupper(trim((string) $parentAnswer));

            $conditionMet = false;
            switch ($dep->operator) {
                case 'EQUALS':
                case 'IN':
                    $conditionMet = in_array($normalizedAnswer, $triggerValues, true);
                    break;
                case 'NOT_EQUALS':
                case 'NOT_IN':
                    $conditionMet = !in_array($normalizedAnswer, $triggerValues, true);
                    break;
                case 'GREATER_THAN':
                    $conditionMet = is_numeric($normalizedAnswer) && is_numeric($triggerValues[0]) && ((float) $normalizedAnswer > (float) $triggerValues[0]);
                    break;
                case 'LESS_THAN':
                    $conditionMet = is_numeric($normalizedAnswer) && is_numeric($triggerValues[0]) && ((float) $normalizedAnswer < (float) $triggerValues[0]);
                    break;
                default:
                    $conditionMet = in_array($normalizedAnswer, $triggerValues, true);
                    break;
            }

            if ($dep->action === 'SHOW') {
                $results[] = $conditionMet;
            } elseif ($dep->action === 'HIDE') {
                $results[] = !$conditionMet;
            } else {
                $results[] = true;
            }
        }

        $logicGroup = $deps->first()->logic_group ?? 'AND';
        if (strtoupper($logicGroup) === 'OR') {
            return in_array(true, $results, true);
        }

        return !in_array(false, $results, true);
    }
}
