<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // 1. Add parent_item_id to mstr_yearly_question_items for questionnaire sub-questions structure
        if (!Schema::hasColumn('mstr_yearly_question_items', 'parent_item_id')) {
            Schema::table('mstr_yearly_question_items', function (Blueprint $table) {
                $table->foreignId('parent_item_id')
                    ->nullable()
                    ->after('section_id')
                    ->constrained('mstr_yearly_question_items')
                    ->nullOnDelete();
            });
        }

        // 2. Create mstr_scoring_indicators for indicator-level configuration per scoring config
        if (!Schema::hasTable('mstr_scoring_indicators')) {
            Schema::create('mstr_scoring_indicators', function (Blueprint $table) {
                $table->id();
                $table->foreignId('scoring_config_id')->constrained('mstr_scoring_configs')->cascadeOnDelete();
                $table->foreignId('indicator_id')->constrained('mstr_indicators')->cascadeOnDelete();
                $table->enum('logic', ['ALL', 'ANY'])->default('ALL');
                $table->text('advice_text')->nullable();
                $table->integer('sort_order')->default(0);
                $table->timestamps();

                $table->unique(['scoring_config_id', 'indicator_id'], 'uniq_config_indicator');
            });
        }

        // 3. Add when_not_asked to mstr_indicator_rules
        if (!Schema::hasColumn('mstr_indicator_rules', 'when_not_asked')) {
            Schema::table('mstr_indicator_rules', function (Blueprint $table) {
                $table->enum('when_not_asked', ['SKIP', 'FAIL'])
                    ->default('SKIP')
                    ->after('passing_values');
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (Schema::hasColumn('mstr_indicator_rules', 'when_not_asked')) {
            Schema::table('mstr_indicator_rules', function (Blueprint $table) {
                $table->dropColumn('when_not_asked');
            });
        }

        Schema::dropIfExists('mstr_scoring_indicators');

        if (Schema::hasColumn('mstr_yearly_question_items', 'parent_item_id')) {
            Schema::table('mstr_yearly_question_items', function (Blueprint $table) {
                $table->dropForeign(['parent_item_id']);
                $table->dropColumn('parent_item_id');
            });
        }
    }
};
