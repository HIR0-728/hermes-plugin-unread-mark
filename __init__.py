"""unread-mark: a louder unread marker in the Hermes Desktop sidebar (desktop/plugin.js).

Style only: the desktop half injects one stylesheet. register() exists so the Python loader
accepts the package.
"""


def register(ctx):  # noqa: ARG001 - nothing agent-side to register
    return None
