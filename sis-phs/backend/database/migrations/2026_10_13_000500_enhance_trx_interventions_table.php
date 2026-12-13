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
        Schema::table('trx_interventions', function (Blueprint $table) {
            $table->foreignId('indicator_id')->nullable()->after('kader_id')->constrained('mstr_indicators')->nullOnDelete();
            $table->string('status', 30)->default('DONE')->after('next_visit_at')->index();
            $table->uuid('resurvey_id')->nullable()->after('status')->constrained('trx_surveys')->nullOnDelete();
            $table->text('outcome_notes')->nullable()->after('resurvey_id');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('trx_interventions', function (Blueprint $table) {
            $table->dropForeign(['indicator_id']);
            $table->dropForeign(['resurvey_id']);
            $table->dropColumn(['indicator_id', 'status', 'resurvey_id', 'outcome_notes']);
        });
    }
};
