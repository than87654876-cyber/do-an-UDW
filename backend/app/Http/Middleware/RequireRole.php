<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RequireRole
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        $user->loadMissing('roles');
        if (!$user->hasRole(...$roles)) {
            return response()->json([
                'message' => 'Bạn không có quyền thực hiện thao tác này.',
                'required_roles' => $roles,
            ], 403);
        }

        return $next($request);
    }
}
