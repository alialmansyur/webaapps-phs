<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureHasMenuAccess
{
    /**
     * Handle an incoming request.
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     * @param  string  ...$menusOrRoles
     */
    public function handle(Request $request, Closure $next, string ...$menusOrRoles): Response
    {
        $user = $request->user();

        if (! $user) {
            abort(401, 'Unauthenticated.');
        }

        $userRole = strtolower((string) ($user->role?->code ?? ''));

        // Admin has superuser access
        if ($userRole === 'admin') {
            return $next($request);
        }

        if (! $user->role) {
            abort(403, 'Akses ditolak: pengguna belum memiliki role.');
        }

        // Get all menu codes assigned to this role in role_menu
        $assignedMenuCodes = $user->role->menus()->pluck('code')->all();

        // Check if any requested menu or role is permitted
        foreach ($menusOrRoles as $item) {
            $itemLower = strtolower(trim($item));

            // Direct role match fallback
            if ($userRole === $itemLower) {
                return $next($request);
            }

            // Direct menu code match or parent group match
            if (in_array($item, $assignedMenuCodes, true)) {
                return $next($request);
            }
        }

        abort(403, 'Akses ditolak: pengguna dengan role ' . $user->role->name . ' tidak memiliki izin untuk menu laporan ini.');
    }
}
