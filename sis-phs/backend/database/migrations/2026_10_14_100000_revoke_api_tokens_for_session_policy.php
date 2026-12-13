<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * One-time revocation of every API token issued before the 60-minute session policy.
     * Those tokens never expire, and some were exposed by the old forgot-password endpoint.
     * Every user signs in again once.
     */
    public function up(): void
    {
        DB::table('personal_access_tokens')->delete();
    }

    public function down(): void
    {
        // Revoked tokens cannot be restored.
    }
};
