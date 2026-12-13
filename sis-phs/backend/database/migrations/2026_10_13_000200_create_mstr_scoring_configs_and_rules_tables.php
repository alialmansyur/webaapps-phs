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
        // 1. Scoring configurations per period
        Schema::create('mstr_scoring_configs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('period_id')->constrained('mstr_periods')->cascadeOnDelete();
            $table->string('name', 255);
            $table->string('version', 50)->default('1.0');
            $table->enum('calculation_method', ['UNWEIGHTED_RATIO', 'ALL_OR_NOTHING', 'WEIGHTED_SCORE'])
                ->default('UNWEIGHTED_RATIO');
            $table->enum('aggregation_level', ['INDIVIDUAL', 'HOUSEHOLD_ALL_OR_NOTHING', 'HOUSEHOLD_AVERAGE'])
                ->default('INDIVIDUAL');
            $table->boolean('is_published')->default(false);
            $table->timestamps();
        });

        // 2. Dynamic indicator scoring rules (matrix evaluation)
        Schema::create('mstr_indicator_rules', function (Blueprint $table) {
            $table->id();
            $table->foreignId('scoring_config_id')->constrained('mstr_scoring_configs')->cascadeOnDelete();
            $table->foreignId('indicator_id')->constrained('mstr_indicators')->cascadeOnDelete();
            $table->foreignId('question_id')->constrained('mstr_questions')->cascadeOnDelete();
            $table->integer('target_min_age')->default(0);
            $table->integer('target_max_age')->nullable();
            $table->enum('target_gender', ['ALL', 'L', 'P'])->default('ALL');
            $table->decimal('weight', 5, 2)->default(1.00);
            $table->enum('passing_rule_type', ['VALUE_IN', 'NUMERIC_RANGE', 'ALL_SUBQUESTIONS_TRUE'])
                ->default('VALUE_IN');
            $table->json('passing_values')->nullable(); // e.g. ["Y"], ["YA"]
            $table->timestamps();

            $table->index(['scoring_config_id', 'indicator_id'], 'idx_cfg_indicator');
        });

        // 3. Scoring classification tiers (Sehat, Pra-Sehat, Tidak Sehat)
        Schema::create('mstr_scoring_tiers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('scoring_config_id')->constrained('mstr_scoring_configs')->cascadeOnDelete();
            $table->string('tier_code', 50); // SEHAT, PRA_SEHAT, TIDAK_SEHAT
            $table->string('tier_label', 100); // Keluarga Sehat, etc.
            $table->decimal('min_score', 5, 4);
            $table->decimal('max_score', 5, 4);
            $table->string('color_hex', 20)->nullable();
            $table->string('badge_tone', 50)->nullable();
            $table->boolean('needs_intervention')->default(false);
            $table->timestamps();

            $table->index(['scoring_config_id', 'tier_code'], 'idx_cfg_tier');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('mstr_scoring_tiers');
        Schema::dropIfExists('mstr_indicator_rules');
        Schema::dropIfExists('mstr_scoring_configs');
    }
};
