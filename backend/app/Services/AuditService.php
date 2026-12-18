<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\UserNotification;

class AuditService
{
    public static function log(?int $userId, string $action, string $entityType, ?int $entityId = null, array $metadata = []): void
    {
        AuditLog::create([
            'user_id' => $userId,
            'action' => $action,
            'entity_type' => $entityType,
            'entity_id' => $entityId,
            'metadata' => $metadata,
        ]);
    }

    public static function notify(int $userId, string $title, string $message, string $type = 'info'): void
    {
        UserNotification::create([
            'user_id' => $userId,
            'title' => $title,
            'message' => $message,
            'type' => $type,
            'is_read' => false,
        ]);
    }
}
