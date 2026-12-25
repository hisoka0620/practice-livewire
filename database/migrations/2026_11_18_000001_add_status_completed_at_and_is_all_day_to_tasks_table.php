<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            $table->enum('status', ['todo', 'in_progress', 'done'])
                ->default('todo')
                ->after('priority');
            $table->timestamp('completed_at')->nullable()->after('status');
            $table->boolean('is_all_day')->default(false)->after('deadline');
        });

        // Backfill completion state from the legacy is_completed column: a
        // completed task becomes status=done with completed_at taken from its
        // last update time.
        DB::table('tasks')
            ->where('is_completed', true)
            ->update([
                'status' => 'done',
                'completed_at' => DB::raw('updated_at'),
            ]);

        Schema::table('tasks', function (Blueprint $table) {
            $table->dropColumn('is_completed');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            $table->boolean('is_completed')->default(false)->after('description');
        });

        DB::table('tasks')
            ->where('status', 'done')
            ->update(['is_completed' => true]);

        Schema::table('tasks', function (Blueprint $table) {
            $table->dropColumn(['status', 'completed_at', 'is_all_day']);
        });
    }
};
