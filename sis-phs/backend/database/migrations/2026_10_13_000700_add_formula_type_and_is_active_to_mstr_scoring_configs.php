<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('mstr_scoring_configs', function (Blueprint $table) {
            if (!Schema::hasColumn('mstr_scoring_configs', 'formula_type')) {
                $table->string('formula_type', 50)->default('UNWEIGHTED_RATIO')->after('name');
            }
            if (!Schema::hasColumn('mstr_scoring_configs', 'description')) {
                $table->text('description')->nullable()->after('formula_type');
            }
            if (!Schema::hasColumn('mstr_scoring_configs', 'is_active')) {
                $table->boolean('is_active')->default(true)->after('is_published');
            }
        });

        // Sync existing data
        DB::table('mstr_scoring_configs')->update([
            'formula_type' => DB::raw('COALESCE(calculation_method, "UNWEIGHTED_RATIO")'),
            'is_active' => DB::raw('COALESCE(is_published, 1)'),
            'description' => 'Konfigurasi penilaian scoring standar IKS.',
        ]);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('mstr_scoring_configs', function (Blueprint $table) {
            $table->dropColumn(['formula_type', 'description', 'is_active']);
        });
    }
};
