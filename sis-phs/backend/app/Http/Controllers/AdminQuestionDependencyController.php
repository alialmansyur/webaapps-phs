<?php

namespace App\Http\Controllers;

use App\Models\Question;
use App\Models\QuestionDependency;
use App\Models\Section;
use App\Models\YearlyQuestionItem;
use App\Models\YearlyQuestionnaire;
use Illuminate\Http\Request;

class AdminQuestionDependencyController extends Controller
{
    public function index(Request $request)
    {
        $query = QuestionDependency::with([
            'questionItem.question',
            'dependsOnItem.question',
        ]);

        if ($questionnaireId = $request->input('questionnaireId')) {
            $query->whereHas('questionItem', function ($q) use ($questionnaireId) {
                $q->where('yearly_questionnaire_id', $questionnaireId);
            });
        }

        $perPage = $request->input('perPage', 20);
        $dependencies = $query->latest()->paginate($perPage);

        return response()->json($dependencies);
    }

    public function options(Request $request)
    {
        $questionnaireId = $request->input('questionnaireId');

        $query = YearlyQuestionItem::with(['question.options', 'section']);
        if ($questionnaireId) {
            $query->where('yearly_questionnaire_id', $questionnaireId);
        }

        $items = $query->orderBy('sort_order', 'asc')->get()->map(function ($item) {
            return [
                'item_id' => $item->id,
                'question_id' => $item->question_id,
                'code' => $item->question?->code,
                'text' => $item->question?->question_text,
                'input_type' => $item->question?->input_type,
                'options' => $item->question?->options?->map(fn ($o) => ['value' => $o->value, 'label' => $o->label]),
                'section' => $item->section?->title,
            ];
        });

        $sections = Section::when($questionnaireId, fn ($q) => $q->where('yearly_questionnaire_id', $questionnaireId))
            ->orderBy('sort_order', 'asc')
            ->get();

        return response()->json([
            'items' => $items,
            'sections' => $sections,
        ]);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'question_item_id' => 'required|exists:mstr_yearly_question_items,id',
            'depends_on_item_id' => 'required|exists:mstr_yearly_question_items,id|different:question_item_id',
            'operator' => 'required|in:EQUALS,NOT_EQUALS,IN,NOT_IN,GREATER_THAN,LESS_THAN',
            'trigger_values' => 'required|array|min:1',
            'trigger_values.*' => 'required|string',
            'action' => 'required|in:SHOW,HIDE',
            'logic_group' => 'nullable|in:AND,OR',
        ]);

        $dependency = QuestionDependency::create([
            'question_item_id' => $validated['question_item_id'],
            'depends_on_item_id' => $validated['depends_on_item_id'],
            'operator' => $validated['operator'],
            'trigger_values' => $validated['trigger_values'],
            'action' => $validated['action'],
            'logic_group' => $validated['logic_group'] ?? 'AND',
        ]);

        return response()->json([
            'message' => 'Aturan percabangan berhasil ditambahkan.',
            'data' => $dependency->load(['questionItem.question', 'dependsOnItem.question']),
        ], 201);
    }

    public function update(Request $request, $id)
    {
        $dependency = QuestionDependency::findOrFail($id);

        $validated = $request->validate([
            'depends_on_item_id' => 'sometimes|exists:mstr_yearly_question_items,id|different:question_item_id',
            'operator' => 'sometimes|in:EQUALS,NOT_EQUALS,IN,NOT_IN,GREATER_THAN,LESS_THAN',
            'trigger_values' => 'sometimes|array|min:1',
            'action' => 'sometimes|in:SHOW,HIDE',
            'logic_group' => 'sometimes|in:AND,OR',
        ]);

        $dependency->update($validated);

        return response()->json([
            'message' => 'Aturan percabangan berhasil diperbarui.',
            'data' => $dependency->load(['questionItem.question', 'dependsOnItem.question']),
        ]);
    }

    public function destroy($id)
    {
        $dependency = QuestionDependency::findOrFail($id);
        $dependency->delete();

        return response()->json(['message' => 'Aturan percabangan berhasil dihapus.']);
    }

    // Sections
    public function storeSection(Request $request)
    {
        $validated = $request->validate([
            'yearly_questionnaire_id' => 'required|exists:mstr_yearly_questionnaires,id',
            'title' => 'required|string|max:150',
            'description' => 'nullable|string',
            'sort_order' => 'nullable|integer',
        ]);

        $section = Section::create([
            'yearly_questionnaire_id' => $validated['yearly_questionnaire_id'],
            'title' => $validated['title'],
            'description' => $validated['description'] ?? null,
            'sort_order' => $validated['sort_order'] ?? 0,
        ]);

        return response()->json(['message' => 'Seksi kuesioner berhasil dibuat.', 'data' => $section], 201);
    }
}
