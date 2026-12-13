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
        // 1. Enhance trx_surveys
        Schema::table('trx_surveys', function (Blueprint $table) {
            $table->string('status', 30)->default('SUBMITTED')->change();

            if (!Schema::hasColumn('trx_surveys', 'revision_count')) {
                $table->unsignedInteger('revision_count')->default(0)->after('status');
            }
            if (!Schema::hasColumn('trx_surveys', 'last_revised_at')) {
                $table->timestamp('last_revised_at')->nullable()->after('revision_count');
            }
            if (!Schema::hasColumn('trx_surveys', 'survey_type')) {
                $table->string('survey_type', 30)->default('INITIAL')->after('last_revised_at')->index();
            }
            if (!Schema::hasColumn('trx_surveys', 'parent_survey_id')) {
                $table->uuid('parent_survey_id')->nullable()->after('survey_type');
            }
            if (!Schema::hasColumn('trx_surveys', 'intervention_case_id')) {
                $table->unsignedBigInteger('intervention_case_id')->nullable()->after('parent_survey_id');
            }
            if (!Schema::hasColumn('trx_surveys', 'void_reason')) {
                $table->text('void_reason')->nullable()->after('notes');
            }
            if (!Schema::hasColumn('trx_surveys', 'voided_by')) {
                $table->unsignedBigInteger('voided_by')->nullable()->after('void_reason');
            }
            if (!Schema::hasColumn('trx_surveys', 'voided_at')) {
                $table->timestamp('voided_at')->nullable()->after('voided_by');
            }
        });

        // Add foreign keys on trx_surveys if not already present
        try {
            Schema::table('trx_surveys', function (Blueprint $table) {
                $table->foreign('parent_survey_id')->references('id')->on('trx_surveys')->nullOnDelete();
            });
        } catch (\Throwable $e) {}

        try {
            Schema::table('trx_surveys', function (Blueprint $table) {
                $table->foreign('voided_by')->references('id')->on('users')->nullOnDelete();
            });
        } catch (\Throwable $e) {}

        // 2. Create trx_intervention_cases
        if (!Schema::hasTable('trx_intervention_cases')) {
            Schema::create('trx_intervention_cases', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('respondent_id');
                $table->unsignedBigInteger('household_id')->nullable();
                $table->unsignedBigInteger('period_id');
                $table->unsignedBigInteger('indicator_id');
                $table->uuid('source_survey_id');
                $table->uuid('latest_survey_id');
                $table->uuid('resolved_by_survey_id')->nullable();
                $table->unsignedBigInteger('assigned_kader_id')->nullable();
                $table->unsignedBigInteger('puskesmas_id')->nullable();
                $table->char('village_id', 10)->nullable();
                $table->char('district_id', 6)->nullable();
                $table->string('status', 30)->default('OPEN')->index();
                $table->dateTime('scheduled_at')->nullable();
                $table->dateTime('next_visit_at')->nullable();
                $table->dateTime('last_visit_at')->nullable();
                $table->timestamp('opened_at')->useCurrent();
                $table->timestamp('closed_at')->nullable();
                $table->text('closed_reason')->nullable();
                $table->string('open_key', 120)->nullable()->unique();
                $table->timestamps();

                $table->foreign('respondent_id')->references('id')->on('mstr_respondents')->cascadeOnDelete();
                $table->foreign('household_id')->references('id')->on('mstr_households')->nullOnDelete();
                $table->foreign('period_id')->references('id')->on('mstr_periods')->cascadeOnDelete();
                $table->foreign('indicator_id')->references('id')->on('mstr_indicators')->cascadeOnDelete();
                $table->foreign('source_survey_id')->references('id')->on('trx_surveys')->cascadeOnDelete();
                $table->foreign('latest_survey_id')->references('id')->on('trx_surveys')->cascadeOnDelete();
                $table->foreign('resolved_by_survey_id')->references('id')->on('trx_surveys')->nullOnDelete();
                $table->foreign('assigned_kader_id')->references('id')->on('users')->nullOnDelete();
                $table->foreign('puskesmas_id')->references('id')->on('mstr_faskes')->nullOnDelete();
                $table->foreign('village_id')->references('id')->on('reg_villages')->nullOnDelete();
                $table->foreign('district_id')->references('id')->on('reg_districts')->nullOnDelete();

                $table->index(['puskesmas_id', 'status']);
                $table->index(['assigned_kader_id', 'status']);
                $table->index(['period_id', 'status']);
            });
        }

        // Add foreign key constraint for intervention_case_id on trx_surveys
        try {
            Schema::table('trx_surveys', function (Blueprint $table) {
                $table->foreign('intervention_case_id')->references('id')->on('trx_intervention_cases')->nullOnDelete();
            });
        } catch (\Throwable $e) {}

        // 3. Create trx_intervention_visits
        if (!Schema::hasTable('trx_intervention_visits')) {
            Schema::create('trx_intervention_visits', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('case_id');
                $table->unsignedBigInteger('kader_id');
                $table->dateTime('visited_at');
                $table->string('activity_type', 50);
                $table->string('topic', 255)->nullable();
                $table->text('result_notes');
                $table->text('follow_up_plan')->nullable();
                $table->dateTime('next_visit_at')->nullable();
                $table->boolean('marks_done')->default(false);
                $table->timestamps();

                $table->foreign('case_id')->references('id')->on('trx_intervention_cases')->cascadeOnDelete();
                $table->foreign('kader_id')->references('id')->on('users')->cascadeOnDelete();
                $table->index(['case_id', 'visited_at']);
            });
        }

        // 4. Create trx_intervention_case_events
        if (!Schema::hasTable('trx_intervention_case_events')) {
            Schema::create('trx_intervention_case_events', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('case_id');
                $table->unsignedBigInteger('actor_user_id')->nullable();
                $table->string('event', 60)->index();
                $table->string('from_status', 30)->nullable();
                $table->string('to_status', 30)->nullable();
                $table->uuid('survey_id')->nullable();
                $table->json('metadata')->nullable();
                $table->timestamp('created_at')->useCurrent();

                $table->foreign('case_id')->references('id')->on('trx_intervention_cases')->cascadeOnDelete();
                $table->foreign('actor_user_id')->references('id')->on('users')->nullOnDelete();
                $table->foreign('survey_id')->references('id')->on('trx_surveys')->nullOnDelete();
            });
        }

        // 5. Create trx_survey_revisions
        if (!Schema::hasTable('trx_survey_revisions')) {
            Schema::create('trx_survey_revisions', function (Blueprint $table) {
                $table->id();
                $table->uuid('survey_id');
                $table->unsignedInteger('revision_no');
                $table->unsignedBigInteger('edited_by');
                $table->text('reason');
                $table->json('before');
                $table->json('after');
                $table->json('summary_before')->nullable();
                $table->json('summary_after')->nullable();
                $table->timestamp('created_at')->useCurrent();

                $table->foreign('survey_id')->references('id')->on('trx_surveys')->cascadeOnDelete();
                $table->foreign('edited_by')->references('id')->on('users')->cascadeOnDelete();
                $table->unique(['survey_id', 'revision_no']);
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('trx_survey_revisions');
        Schema::dropIfExists('trx_intervention_case_events');
        Schema::dropIfExists('trx_intervention_visits');

        try {
            Schema::table('trx_surveys', function (Blueprint $table) {
                $table->dropForeign(['intervention_case_id']);
            });
        } catch (\Throwable $e) {}

        Schema::dropIfExists('trx_intervention_cases');

        try {
            Schema::table('trx_surveys', function (Blueprint $table) {
                $table->dropForeign(['parent_survey_id']);
                $table->dropForeign(['voided_by']);
                $table->dropColumn([
                    'revision_count',
                    'last_revised_at',
                    'survey_type',
                    'parent_survey_id',
                    'intervention_case_id',
                    'void_reason',
                    'voided_by',
                    'voided_at',
                ]);
                $table->string('status', 30)->default('APPROVED')->change();
            });
        } catch (\Throwable $e) {}
    }
};
