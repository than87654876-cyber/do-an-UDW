<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Role;
use App\Models\User;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class AuthController extends Controller
{
    private function formatUser(User $user): array
    {
        $user->loadMissing('roles');
        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'phone' => $user->phone,
            'status' => $user->status,
            'roles' => $user->roleNames(),
        ];
    }

    public function register(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:150', 'unique:users,email'],
            'phone' => ['nullable', 'string', 'max:24'],
            'password' => ['required', 'string', 'min:6'],
        ]);

        $user = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'phone' => $validated['phone'] ?? null,
            'password' => Hash::make($validated['password']),
            'status' => 'active',
        ]);

        $customerRole = Role::firstOrCreate(['name' => 'customer'], ['label' => 'Khách hàng']);
        $user->roles()->attach($customerRole->id);

        $token = $user->createToken('parkingo-api')->plainTextToken;
        AuditService::log($user->id, 'auth.register', 'user', $user->id);

        return response()->json([
            'message' => 'Đăng ký thành công.',
            'data' => [
                'token' => $token,
                'user' => $this->formatUser($user),
            ],
        ], 201);
    }

    public function login(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $user = User::where('email', $validated['email'])->first();
        if (!$user || !Hash::check($validated['password'], $user->password)) {
            return response()->json(['message' => 'Email hoặc mật khẩu không đúng.'], 401);
        }

        if ($user->status !== 'active') {
            return response()->json(['message' => 'Tài khoản đã bị khóa.'], 403);
        }

        $token = $user->createToken('parkingo-api')->plainTextToken;
        AuditService::log($user->id, 'auth.login', 'user', $user->id);

        return response()->json([
            'message' => 'Đăng nhập thành công.',
            'data' => [
                'token' => $token,
                'user' => $this->formatUser($user),
            ],
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $user = $request->user();
        $user?->currentAccessToken()?->delete();
        return response()->json(['message' => 'Đã đăng xuất.']);
    }

    public function me(Request $request): JsonResponse
    {
        return response()->json([
            'data' => $this->formatUser($request->user()),
        ]);
    }

    public function indexUsers(): JsonResponse
    {
        $users = User::with('roles')->orderBy('id')->get()->map(fn (User $u) => $this->formatUser($u));
        return response()->json(['data' => $users]);
    }

    public function updateUserRoles(Request $request, User $user): JsonResponse
    {
        $validated = $request->validate([
            'roles' => ['required', 'array', 'min:1'],
            'roles.*' => ['in:admin,owner,staff,customer'],
            'status' => ['nullable', 'in:active,inactive'],
        ]);

        $roleIds = Role::whereIn('name', $validated['roles'])->pluck('id')->all();
        $user->roles()->sync($roleIds);

        if (isset($validated['status'])) {
            $user->status = $validated['status'];
            $user->save();
        }

        AuditService::log($request->user()->id, 'admin.update_roles', 'user', $user->id, [
            'roles' => $validated['roles'],
            'status' => $user->status,
        ]);

        return response()->json([
            'message' => 'Cập nhật phân quyền thành công.',
            'data' => $this->formatUser($user),
        ]);
    }
}
