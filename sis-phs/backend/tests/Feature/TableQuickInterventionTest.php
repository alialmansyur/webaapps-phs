<?php

namespace Tests\Feature;

use App\Models\Household;
use App\Models\Indicator;
use App\Models\InterventionCase;
use App\Models\Respondent;
use App\Models\Survey;
use App\Models\SurveyAnswer;
use App\Models\User;
use App\Services\DynamicScoringEngineService;
use App\Services\InterventionCaseSyncService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class TableQuickInterventionTest extends TestCase
{
    use DatabaseTransactions;

    public function test_table_data_and_quick_resolve_flow(): void
    {
        // 1. Setup user, respondent, survey with unhealthy indicator (Aktivitas Fisik ID 3)
        $kader = User::where('role_id', 4)->first() ?: User::factory()->create(['role_id' => 4]);
        $respondent = Respondent::first();
        $period = DB::table('mstr_periods')->where('is_active', 1)->first() ?: DB::table('mstr_periods')->first();
        $questionnaire = DB::table('mstr_yearly_questionnaires')->first();

        $survey = Survey::create([
            'id' => Str::uuid(),
            'yearly_questionnaire_id' => $questionnaire->id,
            'period_id' => $period->id,
            'surveyor_user_id' => $kader->id,
            'surveyor_role' => 'KADER',
            'respondent_id' => $respondent->id,
            'age_at_survey' => 28,
            'status' => 'SUBMITTED',
            'survey_type' => 'INITIAL',
            'submitted_at' => now(),
        ]);

        // Question PHS-204 (Aktivitas Fisik) -> N
        $item204 = DB::table('mstr_yearly_question_items')
            ->join('mstr_questions', 'mstr_yearly_question_items.question_id', '=', 'mstr_questions.id')
            ->where('code', 'PHS-204')
            ->select('mstr_yearly_question_items.id')
            ->first();
        $opt204N = DB::table('mstr_question_options')->where('question_id', 67)->where('value', 'N')->first();

        SurveyAnswer::create([
            'survey_id' => $survey->id,
            'yearly_question_item_id' => $item204->id,
            'answer_text' => 'N',
            'answer_option_id' => $opt204N?->id,
        ]);

        // Evaluate dynamic scoring & sync intervention cases
        DynamicScoringEngineService::evaluateAndPersist($survey->id);
        InterventionCaseSyncService::syncFromSurvey($survey->id, $kader->id, 'INITIAL');

        $case = InterventionCase::where('respondent_id', $respondent->id)
            ->where('indicator_id', 3)
            ->where('status', 'OPEN')
            ->first();

        $this->assertNotNull($case, 'Intervention case for Aktivitas Fisik must be created');

        // 2. Test GET table-data
        $tableResponse = $this->actingAs($kader)
            ->getJson("/api/kader/interventions/cases/{$case->id}/table-data");

        $tableResponse->assertOk()
            ->assertJsonStructure([
                'case_id',
                'respondent' => ['id', 'name', 'nik'],
                'survey' => ['id'],
                'items' => [
                    '*' => [
                        'case_id',
                        'indicator_id',
                        'category_name',
                        'education_action',
                        'date',
                        'checked',
                        'is_healthy',
                    ],
                ],
            ]);

        $items = $tableResponse->json('items');
        $this->assertNotEmpty($items);
        $this->assertEquals(3, $items[0]['indicator_id']);
        $this->assertFalse($items[0]['checked']);

        // 3. Test POST quick-resolve (Checking the indicator)
        $resolveResponse = $this->actingAs($kader)
            ->postJson("/api/kader/interventions/cases/{$case->id}/quick-resolve", [
                'items' => [
                    [
                        'indicator_id' => 3,
                        'checked' => true,
                        'date' => now()->format('Y-m-d'),
                        'action_taken' => 'Edukasi pentingnya aktivitas fisik minimal 150 menit per minggu secara terus menerus.',
                    ],
                ],
                'general_notes' => 'Edukasi tatap muka selesai dilaksanakan.',
            ]);

        $resolveResponse->assertOk()
            ->assertJson([
                'success' => true,
                'resolved_count' => 1,
            ]);

        // 4. Verify survey answer updated to healthy passing value ('Y')
        $updatedAnswer = SurveyAnswer::where('survey_id', $survey->id)
            ->where('yearly_question_item_id', $item204->id)
            ->first();

        $this->assertEquals('Y', $updatedAnswer->answer_text);
        $this->assertNotNull($updatedAnswer->answer_option_id);

        // 5. Verify scoring engine summary indicator is now healthy
        $summaryIndicator = DB::table('summary_survey_indicators')
            ->where('survey_id', $survey->id)
            ->where('indicator_id', 3)
            ->first();

        $this->assertEquals(1, $summaryIndicator->is_healthy);

        // 6. Verify intervention case is RESOLVED
        $case->refresh();
        $this->assertEquals('RESOLVED', $case->status);
        $this->assertNotNull($case->closed_at);

        // 7. Verify visit was logged
        $this->assertDatabaseHas('trx_intervention_visits', [
            'case_id' => $case->id,
            'kader_id' => $kader->id,
            'activity_type' => 'EDUKASI',
        ]);
    }
}
