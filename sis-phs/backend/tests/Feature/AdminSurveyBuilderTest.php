<?php

namespace Tests\Feature;

use App\Models\Period;
use App\Models\User;
use App\Models\YearlyQuestionnaire;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminSurveyBuilderTest extends TestCase
{
    use DatabaseTransactions;

    protected User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $adminRoleId = (int) (\DB::table('roles')->where('code', 'admin')->value('id') ?? 1);
        $this->admin = User::factory()->create([
            'role_id' => $adminRoleId,
            'username' => 'builder_admin_' . uniqid(),
            'full_name' => 'Survey Builder Admin',
        ]);
    }

    public function test_admin_can_fetch_survey_builder_data(): void
    {
        Sanctum::actingAs($this->admin);

        $period = Period::where('year', 2026)->first() ?? Period::factory()->create(['year' => 2026, 'is_active' => true]);

        $response = $this->getJson('/api/admin/master/survey-builder/data?period_id=' . $period->id);

        $response->assertStatus(200)
            ->assertJsonStructure([
                'periods',
                'selected_period',
                'questionnaire' => [
                    'id',
                    'title',
                    'period_id',
                    'is_locked',
                    'surveys_count',
                    'sections',
                    'items',
                ],
                'indicators',
                'scoring_config' => [
                    'id',
                    'name',
                    'calculation_method',
                    'is_published',
                    'tiers',
                ],
            ]);
    }

    public function test_admin_can_save_and_update_question_with_branching(): void
    {
        Sanctum::actingAs($this->admin);

        $period = Period::firstOrCreate(['year' => 2099], ['is_active' => false]);
        $questionnaire = YearlyQuestionnaire::firstOrCreate(['period_id' => $period->id], ['title' => 'Kuesioner 2099']);

        // 1. Create parent question
        $resParent = $this->postJson('/api/admin/master/survey-builder/question', [
            'yearly_questionnaire_id' => $questionnaire->id,
            'code' => 'TEST-P1',
            'question_text' => 'Apakah Anda memiliki keluhan?',
            'help_text' => 'Pertanyaan uji coba',
            'input_type' => 'single',
            'min_age' => 15,
            'options' => [
                ['label' => 'Ya', 'value' => 'Y'],
                ['label' => 'Tidak', 'value' => 'N'],
            ],
        ]);
        $resParent->assertStatus(200);
        $parentItemId = $resParent->json('item_id');

        // 2. Create child question branching from parent
        $resChild = $this->postJson('/api/admin/master/survey-builder/question', [
            'yearly_questionnaire_id' => $questionnaire->id,
            'parent_item_id' => $parentItemId,
            'code' => 'TEST-C1',
            'question_text' => 'Jika Ya, keluhan apa?',
            'input_type' => 'single',
            'min_age' => 15,
            'show_if' => ['Ya'],
            'options' => [
                ['label' => 'Demam', 'value' => 'DEMAM'],
                ['label' => 'Batuk', 'value' => 'BATUK'],
            ],
        ]);
        $resChild->assertStatus(200);
        $childItemId = $resChild->json('item_id');

        // Verify dependency created
        $this->assertDatabaseHas('mstr_question_dependencies', [
            'question_item_id' => $childItemId,
            'depends_on_item_id' => $parentItemId,
        ]);
    }

    public function test_admin_can_save_scoring_matrix_and_simulate(): void
    {
        Sanctum::actingAs($this->admin);

        $period = Period::where('year', 2026)->first();
        $builderData = $this->getJson('/api/admin/master/survey-builder/data?period_id=' . $period->id)->json();
        $scoringConfigId = $builderData['scoring_config']['id'];

        $ind = $builderData['indicators'][0];
        $q = $builderData['questionnaire']['items'][0] ?? null;

        if ($q) {
            $saveRes = $this->putJson('/api/admin/master/survey-builder/scoring', [
                'scoring_config_id' => $scoringConfigId,
                'calculation_method' => 'ALL_OR_NOTHING',
                'indicators' => [
                    [
                        'indicator_id' => $ind['id'],
                        'logic' => 'ALL',
                        'advice_text' => 'Edukasi kesehatan khusus',
                        'conditions' => [
                            [
                                'question_id' => $q['question_id'],
                                'passing_values' => ['Y', 'YA', 'Ya'],
                                'when_not_asked' => 'skip',
                            ],
                        ],
                    ],
                ],
            ]);
            $saveRes->assertStatus(200);
        }

        // Test in-memory simulation
        $simRes = $this->postJson('/api/admin/master/survey-builder/simulate', [
            'period_id' => $period->id,
            'age' => 35,
            'gender' => 'L',
            'answers' => [
                'PHS-201' => 'Ya',
                'PHS-202' => 'Ya',
                'PHS-203' => 'Puskesmas',
                'PHS-204' => 'Ya',
                'PHS-205' => 'Ya',
                'PHS-206' => '3 Porsi',
                'PHS-207' => 'Tidak',
                'PHS-208' => 'Tidak',
            ],
        ]);

        $simRes->assertStatus(200)
            ->assertJsonStructure([
                'status',
                'is_healthy',
                'iks_score',
                'applicable_count',
                'healthy_count',
                'indicators',
            ]);
    }

    public function test_admin_can_delete_question_item(): void
    {
        Sanctum::actingAs($this->admin);

        $period = Period::firstOrCreate(['year' => 2099], ['is_active' => false]);
        $questionnaire = YearlyQuestionnaire::firstOrCreate(['period_id' => $period->id], ['title' => 'Kuesioner 2099']);

        // 1. Create a temporary question item
        $res = $this->postJson('/api/admin/master/survey-builder/question', [
            'yearly_questionnaire_id' => $questionnaire->id,
            'code' => 'TEMP-DEL-1',
            'question_text' => 'Pertanyaan untuk dihapus',
            'input_type' => 'single',
            'options' => [
                ['label' => 'Ya', 'value' => 'Y'],
                ['label' => 'Tidak', 'value' => 'N'],
            ],
        ]);
        $res->assertStatus(200);
        $itemId = $res->json('item_id');

        // 2. Delete the item
        $delRes = $this->deleteJson('/api/admin/master/survey-builder/item/' . $itemId);
        $delRes->assertStatus(200)
            ->assertJson([
                'action' => 'deleted',
            ]);

        $this->assertDatabaseMissing('mstr_yearly_question_items', [
            'id' => $itemId,
        ]);
    }
}

