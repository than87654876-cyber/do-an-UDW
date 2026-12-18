<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\ParkingSession;
use App\Models\Payment;
use App\Services\AuditService;
use App\Services\AvailabilityService;
use App\Services\SlotStateResolver;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PaymentController extends Controller
{
    public function __construct(private readonly SlotStateResolver $resolver) {}

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $user->loadMissing('roles');

        $query = Payment::with(['session.lot', 'session.slot', 'user'])->latest();
        if (!$user->hasRole('admin', 'owner', 'staff') || $request->boolean('mine')) {
            $query->where('user_id', $user->id);
        }

        return response()->json(['data' => $query->get()]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'session_id' => ['required', 'exists:parking_sessions,id'],
            'method' => ['nullable', 'in:vietqr,simulated_vietqr,cash'],
        ]);

        $user = $request->user();
        $session = ParkingSession::with(['lot', 'slot'])->findOrFail($validated['session_id']);

        if ($session->user_id !== $user->id && !$user->hasRole('admin', 'owner', 'staff')) {
            return response()->json(['message' => 'Forbidden.'], 403);
        }

        if ($session->status === 'paid' || $session->status === 'closed') {
            return response()->json(['message' => 'Phiên gửi xe này đã được thanh toán.'], 409);
        }

        $amount = max(0, (int) $session->fee_amount);
        if ($amount === 0) {
            // Compute provisional amount if still active
            $minutes = max(1, (int) $session->check_in_at->diffInMinutes(CarbonImmutable::now()));
            $hours = max(1, (int) ceil($minutes / 60));
            $rate = $session->slot?->zone?->hourly_rate ?? $session->lot->car_hourly_rate;
            $amount = $hours * (int) $rate;
        }

        $txRef = 'VQR-' . strtoupper(Str::random(10));
        $method = $validated['method'] ?? 'simulated_vietqr';
        $payload = "VIETQR|PARKINGO|REF={$txRef}|AMT={$amount}|LOT={$session->lot->code}";
        $qrUrl = "https://img.vietqr.io/image/MB-0901000001-compact2.png?amount={$amount}&addInfo=" . urlencode($txRef);

        $payment = Payment::create([
            'session_id' => $session->id,
            'user_id' => $session->user_id,
            'amount' => $amount,
            'method' => $method,
            'transaction_ref' => $txRef,
            'vietqr_payload' => $payload,
            'vietqr_image_url' => $qrUrl,
            'status' => 'pending',
            'is_simulated' => $method === 'simulated_vietqr',
        ]);

        AuditService::log($user->id, 'payment.create', 'payment', $payment->id, [
            'transaction_ref' => $txRef,
            'amount' => $amount,
        ]);

        return response()->json([
            'message' => 'Đã tạo yêu cầu thanh toán VietQR.',
            'data' => $payment,
        ], 201);
    }

    public function webhook(Request $request): JsonResponse
    {
        $secret = env('VIETQR_WEBHOOK_SECRET');
        if ($secret) {
            $signature = (string) $request->header('X-Webhook-Signature', '');
            $expected = hash_hmac('sha256', $request->getContent(), $secret);
            if (!hash_equals($expected, $signature)) {
                return response()->json(['message' => 'Chữ ký webhook không hợp lệ.'], 401);
            }
        }

        $validated = $request->validate([
            'transaction_ref' => ['required', 'string'],
            'external_tx_id' => ['required', 'string', 'max:96'],
            'amount' => ['required', 'integer', 'min:0'],
        ]);

        return $this->processPaymentConfirmation(
            $validated['transaction_ref'],
            $validated['external_tx_id'],
            (int) $validated['amount'],
            false
        );
    }

    public function simulateWebhook(Request $request, Payment $payment): JsonResponse
    {
        $user = $request->user();
        if ($payment->user_id !== $user->id && !$user->hasRole('admin', 'owner', 'staff')) {
            return response()->json(['message' => 'Forbidden.'], 403);
        }

        $externalId = 'SIM-BANK-' . strtoupper(Str::random(10));
        return $this->processPaymentConfirmation(
            $payment->transaction_ref,
            $externalId,
            $payment->amount,
            true
        );
    }

    private function processPaymentConfirmation(
        string $transactionRef,
        string $externalTxId,
        int $amount,
        bool $isSimulated
    ): JsonResponse {
        $result = DB::transaction(function () use ($transactionRef, $externalTxId, $amount, $isSimulated) {
            // Idempotency check: duplicate webhook with same external_tx_id returns 200 safely
            $existingByExternal = Payment::where('external_tx_id', $externalTxId)->first();
            if ($existingByExternal) {
                return ['payment' => $existingByExternal, 'idempotent' => true];
            }

            $payment = Payment::where('transaction_ref', $transactionRef)->lockForUpdate()->first();
            if (!$payment) {
                return ['error' => 'Không tìm thấy giao dịch.', 'status' => 404];
            }

            if ($payment->status === 'paid') {
                return ['payment' => $payment, 'idempotent' => true];
            }

            if ($amount < $payment->amount) {
                return ['error' => 'Số tiền thanh toán không đủ.', 'status' => 422];
            }

            $now = CarbonImmutable::now();
            $payment->external_tx_id = $externalTxId;
            $payment->status = 'paid';
            $payment->is_simulated = $isSimulated || $payment->is_simulated;
            $payment->paid_at = $now;
            $payment->save();

            $session = ParkingSession::with('slot')->where('id', $payment->session_id)->lockForUpdate()->first();
            if ($session) {
                $session->fee_amount = $payment->amount;
                $session->status = 'paid';
                // Only release slot immediately if staff already checked out;
                // Self-checkout qr_gate sessions wait for confirm-exit (Spec Section 4 Step 7 & Section 6 Rule 7)
                $staffCheckedOut = $session->check_out_at !== null;
                $session->save();

                if ($staffCheckedOut && $session->slot) {
                    $session->slot->manual_override = false;
                    $session->slot->sensor_occupied = false;
                    $session->slot->save();
                    $this->resolver->resolveAndSave($session->slot);
                    AvailabilityService::touchLot($session->lot_id);
                }
            }

            AuditService::log($payment->user_id, 'payment.paid', 'payment', $payment->id, [
                'external_tx_id' => $externalTxId,
                'is_simulated' => $payment->is_simulated,
            ]);
            AuditService::notify(
                $payment->user_id,
                'Thanh toán thành công',
                "Giao dịch {$payment->transaction_ref} (" . number_format($payment->amount) . 'đ) đã được xác nhận.',
                'payment'
            );

            return ['payment' => $payment->fresh('session'), 'idempotent' => false];
        });

        if (isset($result['error'])) {
            return response()->json(['message' => $result['error']], $result['status']);
        }

        return response()->json([
            'message' => $result['idempotent']
                ? 'Giao dịch đã được xử lý trước đó (idempotent).'
                : ($result['payment']->is_simulated
                    ? 'Thanh toán giả lập đã xác nhận (demo — không kết nối ngân hàng thật).'
                    : 'Webhook xác nhận thanh toán thành công.'),
            'data' => $result['payment'],
        ]);
    }
}
