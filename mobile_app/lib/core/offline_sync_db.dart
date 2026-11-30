import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:path/path.dart';
import 'package:sqflite/sqflite.dart';

/// Offline SQLite queue for Flutter Driver Mode.
/// Stores odometer readings, trip starts/completions, and trip expenses offline
/// with client-generated idempotency keys to guarantee zero duplicate transactions.
class OfflineSyncDatabase {
  static Database? _db;

  static Future<Database> get instance async {
    if (_db != null) return _db!;
    final dbPath = join(await getDatabasesPath(), 'openroute_driver_offline.db');
    _db = await openDatabase(
      dbPath,
      version: 1,
      onCreate: (db, version) async {
        await db.execute('''
          CREATE TABLE sync_queue (
            idempotency_key TEXT PRIMARY KEY,
            action TEXT NOT NULL,
            trip_id TEXT NOT NULL,
            payload_json TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'PENDING',
            created_at TEXT NOT NULL
          )
        ''');
      },
    );
    return _db!;
  }

  static Future<void> enqueue({
    required String idempotencyKey,
    required String action,
    required String tripId,
    required Map<String, dynamic> payload,
  }) async {
    final db = await instance;
    await db.insert(
      'sync_queue',
      {
        'idempotency_key': idempotencyKey,
        'action': action,
        'trip_id': tripId,
        'payload_json': jsonEncode(payload),
        'status': 'PENDING',
        'created_at': DateTime.now().toIso8601String(),
      },
      conflictAlgorithm: ConflictAlgorithm.ignore,
    );
  }

  static Future<int> flushToServer({
    required String apiBaseUrl,
    required String bearerToken,
  }) async {
    final db = await instance;
    final pending = await db.query(
      'sync_queue',
      where: 'status = ?',
      whereArgs: ['PENDING'],
      orderBy: 'created_at ASC',
    );
    if (pending.isEmpty) return 0;

    final items = pending.map((row) {
      return {
        'idempotency_key': row['idempotency_key'],
        'action': row['action'],
        'trip_id': row['trip_id'],
        'payload': jsonDecode(row['payload_json'] as String),
      };
    }).toList();

    final resp = await http.post(
      Uri.parse('$apiBaseUrl/api/driver/sync'),
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer $bearerToken',
      },
      body: jsonEncode({'items': items}),
    );

    if (resp.statusCode != 200) {
      throw Exception('Sync failed (${resp.statusCode})');
    }

    final decoded = jsonDecode(resp.body) as Map<String, dynamic>;
    final results = (decoded['results'] as List<dynamic>? ?? []);
    int syncedCount = 0;

    for (final res in results) {
      final key = res['idempotency_key'] as String;
      final status = res['status'] as String;
      await db.update(
        'sync_queue',
        {'status': status},
        where: 'idempotency_key = ?',
        whereArgs: [key],
      );
      if (status == 'SYNCED') syncedCount++;
    }
    return syncedCount;
  }
}
