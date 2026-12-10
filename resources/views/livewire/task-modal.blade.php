<div>
    {{-- Modal display --}}
    <flux:modal
        wire:model="show"
        name="task-modal"
        class="md:w-96"
        wire:close="close"
    >
        <form wire:submit="save">
            <div class="space-y-6">
                <div>
                    <flux:heading size="lg">
                        {{ $task ? 'Edit task' : 'Create task' }}
                    </flux:heading>
                    <flux:text class="mt-2">
                        {{ $task ? 'Edit your task.' : "Let's create your task." }}
                    </flux:text>
                </div>
                <flux:input
                    wire:model.blur="form.title"
                    label="Title"
                    placeholder="Enter Title"
                />
                <flux:textarea
                    wire:model.blur="form.description"
                    label="Description"
                    placeholder="Enter description."
                />
                <div class="w-fit">
                    <flux:select
                        wire:model.blur="form.priority"
                        label="Priority"
                        placeholder="Select priority"
                    >
                        <flux:select.option value="low">
                            Low</flux:select.option>
                        <flux:select.option value="medium">
                            Medium</flux:select.option>
                        <flux:select.option value="high">
                            High</flux:select.option>
                    </flux:select>
                </div>
                <div class="w-fit">
                    <flux:select
                        wire:model.blur="form.status"
                        label="Status"
                        placeholder="Select status"
                    >
                        <flux:select.option value="todo">
                            To do</flux:select.option>
                        <flux:select.option value="in_progress">
                            In progress</flux:select.option>
                        <flux:select.option value="done">
                            Done</flux:select.option>
                    </flux:select>
                </div>
                <div x-data="taskDeadlineInput($wire)">
                    <flux:input
                        x-bind:type="$wire.form.allDay ? 'date' : 'datetime-local'"
                        x-ref="deadline"
                        x-on:change="update($event.target.value)"
                        label="Deadline"
                    />
                    <flux:checkbox
                        wire:model.live="form.allDay"
                        label="All day"
                    />
                </div>
                @if ($task)
                    <div class="flex gap-2 border-t pt-4">
                        <flux:button
                            type="button"
                            wire:click="toggleCompletion"
                        >
                            {{ $task->is_completed ? 'Mark incomplete' : 'Mark complete' }}
                        </flux:button>
                        <flux:button
                            type="button"
                            variant="danger"
                            wire:click="deleteTask"
                        >
                            Delete task
                        </flux:button>
                    </div>
                @endif
                <div class="flex space-x-2">
                    <flux:spacer />
                    <flux:button wire:click="close">Cancel
                    </flux:button>
                    <flux:button
                        type="submit"
                        variant="primary"
                    >
                        {{ $task ? 'Update' : 'Create' }}
                    </flux:button>
                </div>
            </div>
        </form>
    </flux:modal>
</div>
