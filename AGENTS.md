# Working in this repository

Use the repository as the shared record of the project. Follow its existing layout, naming, and commands. Create a folder only when a task needs it.

## Finding context

- Start with the user's request. Inspect the relevant code and tests.
- Use `README.md` for setup and commands. Read the parts of `docs/` that apply to the feature you are changing.
- When resuming work, look in `tasks/` for a matching note. Check its claims against the current code before continuing.

## Placing work

- Put code and tests beside comparable existing files (`src/` and `tests/`).
- Put lasting project rules and design decisions in the relevant `docs/` page. Update that page when your change affects what it says.
- Put reusable commands in `scripts/` when the project has no existing equivalent. Use the project's existing build and test commands first.
- For work that will span sessions, keep one `tasks/<task-name>.md` note. Record the goal, what is done, what has been verified, and the next concrete step. Skip the note for a small task finished in one session.

## Finishing

- Run the checks relevant to the change.
- Report what changed, which checks ran, and what remains unverified.
- If work is unfinished, update the task note so a fresh session can resume.
