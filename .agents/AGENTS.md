# Global Rules

- Any long-running server background processes (like dev servers, uvicorn, nodemon, etc.) should NOT be run silently in the background by the agent using `run_command` with `WaitMsBeforeAsync`. Instead, the agent MUST print the command out in the chat and instruct the user to run it directly in their own terminal so they can see live logs.
