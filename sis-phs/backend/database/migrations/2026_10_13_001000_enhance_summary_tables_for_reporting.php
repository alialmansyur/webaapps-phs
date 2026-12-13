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
        Schema::table('summary_surveys', function (Blueprint $table) {
            if (! Schema::hasColumn('summary_surveys', 'period_id')) {
                $table->foreignId('period_id')
                    ->nullable()
                    ->after('survey_id')
                    ->constrained('mstr_periods')
                    ->nullOnDelete();
            }

            if (! Schema::hasColumn('summary_surveys', 'respondent_id')) {
                $table->foreignId('respondent_id')
                    ->nullable()
                    ->after('surveyor_user_id')
                    ->constrained('mstr_respondents')
                    ->nullOnDelete();
            }

            if (! Schema::hasColumn('summary_surveys', 'is_latest')) {
                $table->boolean('is_latest')
                    ->default(true)
                    ->after('status');
            }

            if (! Schema::hasColumn('summary_surveys', 'is_healthy')) {
                $table->boolean('is_healthy')
                    ->default(false)
                    ->after('is_phs_healthy');
            }

            if (! Schema::hasColumn('summary_surveys', 'total_applicable')) {
                $table->unsignedTinyInteger('total_applicable')
                    ->default(0)
                    ->after('is_healthy');
            }

            $table->index(['period_id', 'respondent_id', 'is_latest'], 'idx_ss_period_resp_latest');
            $table->index(['puskesmas_id', 'village_id', 'is_latest'], 'idx_ss_pkm_vil_latest');
        });

        Schema::table('summary_survey_indicators', function (Blueprint $table) {
            if (! Schema::hasColumn('summary_survey_indicators', 'period_id')) {
                $table->foreignId('period_id')
                    ->nullable()
                    ->after('indicator_id')
                    ->constrained('mstr_periods')
                    ->nullOnDelete();
            }

            $table->index(['period_id', 'indicator_id'], 'idx_ssi_period_ind');
            $table->index(['puskesmas_id', 'village_id', 'indicator_id'], 'idx_ssi_pkm_vil_ind');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('summary_survey_indicators', function (Blueprint $table) {
            $table->dropIndex('idx_ssi_period_ind');
            $table->dropIndex('idx_ssi_pkm_vil_ind');
            $table->dropForeign(['period_id']);
            $table->dropColumn('period_id');
        });

        Schema::table('summary_surveys', function (Blueprint $table) {
            $table->dropIndex('idx_ss_period_resp_latest');
            $table->dropIndex('idx_ss_pkm_vil_latest');
            $table->dropForeign(['period_id']);
            $table->dropForeign(['respondent_id']);
            $table->dropColumn(['period_id', 'respondent_id', 'is_latest', 'is_healthy', 'total_applicable']);
        });
    }
};
