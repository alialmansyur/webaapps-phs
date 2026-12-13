<?php

namespace Tests\Feature;

use App\Models\Indicator;
use App\Models\IndicatorRule;
use App\Models\Period;
use App\Models\Question;
use App\Models\QuestionDependency;
use App\Models\ScoringConfig;
use App\Models\ScoringTier;
use App\Models\Section;
use App\Models\YearlyQuestionItem;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class DynamicIksSchemaTest extends TestCase
{
    use DatabaseTransactions;

    public function test_indicators_are_seeded_and_have_questions_linked(): void
    {
        $this->assertDatabaseHas('mstr_indicators', [
            'code' => 'IND_TEKANAN_DARAH',
        ]);
        $this->assertDatabaseHas('mstr_indicators', [
            'code' => 'IND_GULA_DARAH',
        ]);

        $indicator = Indicator::where('code', 'IND_TEKANAN_DARAH')->first();
        $this->assertNotNull($indicator);
        $this->assertGreaterThan(0, $indicator->questions()->count());

        $question = Question::where('code', 'PHS-201')->first();
        $this->assertNotNull($question);
        $this->assertEquals($indicator->id, $question->indicator_id);
    }

    public function test_question_hierarchy_and_branching_dependency(): void
    {
        $q202 = Question::where('code', 'PHS-202')->first();
        $q203 = Question::where('code', 'PHS-203')->first();

        $this->assertNotNull($q202);
        $this->assertNotNull($q203);
        $this->assertEquals($q202->id, $q203->parent_question_id);

        $dep = QuestionDependency::whereHas('questionItem.question', function ($q) {
            $q->where('code', 'PHS-203');
        })->whereHas('dependsOnItem.question', function ($q) {
            $q->where('code', 'PHS-202');
        })->first();

        $this->assertNotNull($dep);
        $this->assertEquals('EQUALS', $dep->operator);
        $this->assertEquals(['Y'], $dep->trigger_values);
        $this->assertEquals('SHOW', $dep->action);
    }

    public function test_scoring_config_has_rules_and_tiers(): void
    {
        $config = ScoringConfig::where('is_published', true)->first();
        $this->assertNotNull($config);

        $this->assertGreaterThanOrEqual(6, $config->rules()->count());
        $this->assertGreaterThanOrEqual(2, $config->tiers()->count());

        $sehatTier = $config->tiers()->where('tier_code', 'SEHAT')->first();
        $this->assertNotNull($sehatTier);
        $this->assertGreaterThanOrEqual(0.8000, (float) $sehatTier->min_score);
        $this->assertEquals(1.0000, (float) $sehatTier->max_score);
        $this->assertFalse($sehatTier->needs_intervention);

        $unhealthyTier = $config->tiers()->where('tier_code', 'TIDAK_SEHAT')->first();
        $this->assertNotNull($unhealthyTier);
        $this->assertTrue($unhealthyTier->needs_intervention);
    }

    public function test_sections_group_yearly_question_items(): void
    {
        $section = Section::first();
        $this->assertNotNull($section);
        $this->assertGreaterThan(0, $section->items()->count());

        $item = YearlyQuestionItem::whereNotNull('section_id')->first();
        $this->assertNotNull($item);
        $this->assertNotNull($item->section);
    }
}
