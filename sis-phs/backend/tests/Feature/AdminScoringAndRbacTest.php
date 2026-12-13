<?php

namespace Tests\Feature;

use App\Models\Indicator;
use App\Models\Period;
use App\Models\Question;
use App\Models\ScoringConfig;
use App\Models\User;
use App\Models\YearlyQuestionItem;
use App\Models\YearlyQuestionnaire;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminScoringAndRbacTest extends TestCase
{
    use DatabaseTransactions;

    public function test_kader_cannot_access_admin_scoring_config_or_master_questions(): void
    {
        $kaderRoleId = (int) (\DB::table('roles')->where('code', 'kader')->value('id') ?? 4);
        $kader = User::factory()->create([
            'role_id' => $kaderRoleId,
            'username' => 'kader_block_'.uniqid(),
            'full_name' => 'Kader Block Test',
        ]);

        Sanctum::actingAs($kader);

        $response = $this->getJson('/api/admin/master/scoring-configs');
        $response->assertStatus(403);

        $questionsResponse = $this->postJson('/api/admin/master/questions', [
            'code' => 'TEST-HACK',
            'question_text' => 'Bypass attempt',
            'input_type' => 'RADIO',
        ]);
        $questionsResponse->assertStatus(403);
    }

    public function test_admin_can_manage_scoring_configs_rules_and_tiers(): void
    {
        $adminRoleId = (int) (\DB::table('roles')->where('code', 'admin')->value('id') ?? 1);
        $admin = User::factory()->create([
            'role_id' => $adminRoleId,
            'username' => 'admin_test_'.uniqid(),
            'full_name' => 'Admin Test User',
        ]);

        $period = Period::firstOrCreate(['year' => 2026], ['is_active' => true]);

        Sanctum::actingAs($admin);

        // 1. Create scoring config
        $createResponse = $this->postJson('/api/admin/master/scoring-configs', [
            'period_id' => $period->id,
            'name' => 'Konfigurasi IKS Khusus',
            'formula_type' => 'WEIGHTED_SCORE',
            'description' => 'Untuk evaluasi berbobot',
            'is_active' => false,
        ]);
        $createResponse->assertCreated();
        $configId = $createResponse->json('data.id');

        // 2. Add rule
        $indicator = Indicator::firstOrCreate(['code' => 'TEST-IND-CONFIG'], ['name' => 'Indikator Uji', 'is_active' => true]);
        $question = Question::firstOrCreate(['code' => 'TEST-Q-CONFIG'], [
            'question_text' => 'Pertanyaan Uji',
            'input_type' => 'RADIO',
            'indicator' => 'Indikator Uji',
            'indicator_id' => $indicator->id,
            'is_active' => true,
        ]);

        $ruleResponse = $this->postJson("/api/admin/master/scoring-configs/{$configId}/rules", [
            'indicator_id' => $indicator->id,
            'question_id' => $question->id,
            'passing_values' => ['Y', '1'],
            'weight' => 2.5,
            'target_min_age' => 15,
        ]);
        $ruleResponse->assertCreated();
        $ruleResponse->assertJsonPath('data.weight', 2.5);

        // 3. Add tier
        $tierResponse = $this->postJson("/api/admin/master/scoring-configs/{$configId}/tiers", [
            'tier_code' => 'SEHAT',
            'tier_label' => 'Keluarga Sehat',
            'min_score' => 0.8000,
            'max_score' => 1.0000,
            'color_hex' => '#10b981',
        ]);
        $tierResponse->assertCreated();
        $tierResponse->assertJsonPath('data.tier_code', 'SEHAT');

        // 4. Fetch detail
        $showResponse = $this->getJson("/api/admin/master/scoring-configs/{$configId}");
        $showResponse->assertOk();
        $showResponse->assertJsonPath('name', 'Konfigurasi IKS Khusus');
        $showResponse->assertJsonCount(1, 'rules');
        $showResponse->assertJsonCount(1, 'tiers');

        // 5. Update config
        $updateResponse = $this->putJson("/api/admin/master/scoring-configs/{$configId}", [
            'name' => 'Konfigurasi IKS Terupdate',
        ]);
        $updateResponse->assertOk();
        $updateResponse->assertJsonPath('data.name', 'Konfigurasi IKS Terupdate');

        // 6. Delete config
        $deleteResponse = $this->deleteJson("/api/admin/master/scoring-configs/{$configId}");
        $deleteResponse->assertOk();
        $this->assertDatabaseMissing('mstr_scoring_configs', ['id' => $configId]);
    }

    public function test_admin_can_manage_branching_dependencies(): void
    {
        $adminRoleId = (int) (\DB::table('roles')->where('code', 'admin')->value('id') ?? 1);
        $admin = User::factory()->create([
            'role_id' => $adminRoleId,
            'username' => 'admin_branch_'.uniqid(),
            'full_name' => 'Admin Branch User',
        ]);

        $period = Period::firstOrCreate(['year' => 2026], ['is_active' => true]);
        $questionnaire = YearlyQuestionnaire::firstOrCreate(
            ['period_id' => $period->id],
            ['title' => 'Kuesioner Utama 2026']
        );

        $qParent = Question::firstOrCreate(['code' => 'TEST-P-202'], ['question_text' => 'Cek Darah?', 'input_type' => 'RADIO', 'is_active' => true]);
        $qChild = Question::firstOrCreate(['code' => 'TEST-C-203'], ['question_text' => 'Dimana?', 'input_type' => 'RADIO', 'is_active' => true]);

        $itemParent = YearlyQuestionItem::firstOrCreate([
            'yearly_questionnaire_id' => $questionnaire->id,
            'question_id' => $qParent->id,
        ], ['sort_order' => 10, 'is_mandatory' => true]);

        $itemChild = YearlyQuestionItem::firstOrCreate([
            'yearly_questionnaire_id' => $questionnaire->id,
            'question_id' => $qChild->id,
        ], ['sort_order' => 11, 'is_mandatory' => true]);

        Sanctum::actingAs($admin);

        // Add branching dependency
        $depResponse = $this->postJson('/api/admin/master/question-dependencies', [
            'question_item_id' => $itemChild->id,
            'depends_on_item_id' => $itemParent->id,
            'operator' => 'EQUALS',
            'trigger_values' => ['Y'],
            'action' => 'SHOW',
            'logic_group' => 'AND',
        ]);

        $depResponse->assertCreated();
        $depId = $depResponse->json('data.id');

        $listResponse = $this->getJson('/api/admin/master/question-dependencies');
        $listResponse->assertOk();

        // Delete dependency
        $delResponse = $this->deleteJson("/api/admin/master/question-dependencies/{$depId}");
        $delResponse->assertOk();
        $this->assertDatabaseMissing('mstr_question_dependencies', ['id' => $depId]);
    }
}
