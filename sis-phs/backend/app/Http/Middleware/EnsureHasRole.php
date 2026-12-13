<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureHasRole
{
    /**
     * Handle an incoming request.
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     * @param  string  ...$roles
     */
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();

        if (! $user) {
            abort(401, 'Unauthenticated.');
        }

        $userRole = strtolower((string) ($user->role?->code ?? ''));

        // Admin has superuser access to administrative and monitoring resources
        if ($userRole === 'admin') {
            return $next($request);
        }

        $allowedRoles = array_map('strtolower', $roles);
        if (in_array($userRole, $allowedRoles, true)) {
            return $next($request);
        }

        abort(403, 'Akses ditolak: pengguna dengan role ' . ($userRole ?: 'tanpa role') . ' tidak memiliki izin untuk fitur ini.');
    }
}
