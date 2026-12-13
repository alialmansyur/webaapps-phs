<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Laravel\Sanctum\Sanctum;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // A token stops working as soon as its user or the user's role is deactivated.
        Sanctum::authenticateAccessTokensUsing(function ($accessToken, bool $isValid): bool {
            if (! $isValid) {
                return false;
            }

            $user = $accessToken->tokenable;

            return $user !== null
                && (bool) $user->is_active
                && ($user->role === null || (bool) $user->role->is_active);
        });

        RateLimiter::for('login', function (Request $request) {
            $username = mb_strtolower((string) $request->input('username', ''));

            // Per account + IP only: many kaders share carrier/office IPs, so no IP-wide cap.
            return Limit::perMinute(5)->by('login:'.$username.'|'.$request->ip());
        });
    }
}
