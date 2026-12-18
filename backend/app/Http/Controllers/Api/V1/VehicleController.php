<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Vehicle;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class VehicleController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $vehicles = $request->user()->vehicles()->latest()->get();
        return response()->json(['data' => $vehicles]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'plate_number' => ['required', 'string', 'max:32'],
            'vehicle_type' => ['required', 'in:motorbike,car'],
            'description' => ['nullable', 'string', 'max:150'],
        ]);

        $vehicle = $request->user()->vehicles()->create([
            'plate_number' => strtoupper(trim($validated['plate_number'])),
            'vehicle_type' => $validated['vehicle_type'],
            'description' => $validated['description'] ?? null,
        ]);

        return response()->json(['data' => $vehicle], 201);
    }

    public function destroy(Request $request, Vehicle $vehicle): JsonResponse
    {
        if ($vehicle->user_id !== $request->user()->id && !$request->user()->hasRole('admin')) {
            return response()->json(['message' => 'Forbidden.'], 403);
        }
        $vehicle->delete();
        return response()->json(['message' => 'Đã xóa phương tiện.']);
    }
}
