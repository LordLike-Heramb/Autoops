import shlex
import re
from typing import NamedTuple, Optional, Dict, Any, List

PROTECTED_CONTAINER_PREFIXES = ("autoops-", "autoops_")
ALLOWED_VERBS = ("restart", "stop", "start", "update")

class ParsedCommand(NamedTuple):
    is_valid: bool
    verb: Optional[str]
    target: Optional[str]
    options: Dict[str, Any]
    error: Optional[str]

def parse_docker_command(cmd_str: str, default_target: str = "") -> ParsedCommand:
    """
    Deterministically parses and validates a docker command string.
    Disallows shell chaining (&&, ||, ;, |, `, $).
    Extracts action verb, options, and target container.
    """
    if not cmd_str or not cmd_str.strip():
        return ParsedCommand(False, None, None, {}, "Empty command")

    cmd = cmd_str.strip()

    # Reject shell chaining and injections
    if any(char in cmd for char in (";", "|", "&", "`", "$", "\n", "\r")):
        return ParsedCommand(False, None, None, {}, "Shell chaining and redirection operators are strictly prohibited")

    try:
        tokens = shlex.split(cmd)
    except Exception as e:
        return ParsedCommand(False, None, None, {}, f"Command parsing error: {e}")

    if not tokens or tokens[0] != "docker":
        return ParsedCommand(False, None, None, {}, "Command must start with 'docker'")

    if len(tokens) < 2:
        return ParsedCommand(False, None, None, {}, "Missing docker sub-command")

    verb = tokens[1].lower()
    if verb not in ALLOWED_VERBS:
        return ParsedCommand(False, verb, None, {}, f"Verb '{verb}' is not permitted. Allowed: {', '.join(ALLOWED_VERBS)}")

    opts: Dict[str, Any] = {}
    pos_args: List[str] = []

    i = 2
    while i < len(tokens):
        token = tokens[i]
        if token in ("-t", "--time", "--timeout"):
            if i + 1 < len(tokens):
                try:
                    opts["timeout"] = int(tokens[i + 1])
                except ValueError:
                    return ParsedCommand(False, verb, None, {}, "Invalid integer for timeout option")
                i += 2
                continue
            return ParsedCommand(False, verb, None, {}, "Missing argument for timeout option")
        elif token.startswith("--time=") or token.startswith("--timeout="):
            try:
                opts["timeout"] = int(token.split("=", 1)[1])
            except ValueError:
                return ParsedCommand(False, verb, None, {}, "Invalid integer for timeout option")
            i += 1
            continue
        elif token in ("-m", "--memory"):
            if i + 1 < len(tokens):
                opts["memory"] = tokens[i + 1]
                i += 2
                continue
            return ParsedCommand(False, verb, None, {}, "Missing argument for memory option")
        elif token.startswith("--memory="):
            opts["memory"] = token.split("=", 1)[1]
            i += 1
            continue
        elif token.startswith("-"):
            # Unknown flag
            i += 1
            continue
        else:
            pos_args.append(token)
            i += 1

    target = pos_args[0] if pos_args else default_target
    if not target:
        return ParsedCommand(False, verb, None, opts, "No target container specified")

    # Guard against mutating AutoOps infrastructure
    if any(target.startswith(prefix) for prefix in PROTECTED_CONTAINER_PREFIXES):
        return ParsedCommand(False, verb, target, opts, f"Target '{target}' is protected AutoOps infrastructure")

    return ParsedCommand(True, verb, target, opts, None)


def evaluate_command_risk(
    command_str: str,
    incident_container: str,
    model_risk: str = "HIGH",
    confidence: int = 0,
    stderr_logs: str = "",
    exit_code: Optional[int] = None,
) -> tuple[str, str]:
    """
    Evaluates risk deterministically outside the LLM.
    Returns (risk_level, explanation).
    
    Rule:
    - Only 'docker restart <incident_container>' can ever qualify for LOW (auto-approve).
    - Model confidence must be >= 50 and model requested LOW.
    - Any other verb (stop, update), different target, or chain forces HIGH.
    - Keyword heuristics may ONLY RAISE risk to HIGH, NEVER lower it to LOW.
    """
    parsed = parse_docker_command(command_str, default_target=incident_container)
    if not parsed.is_valid:
        return "HIGH", f"Command requires manual review: {parsed.error}"

    # Target scoping
    if parsed.target != incident_container:
        return "HIGH", f"Command targets '{parsed.target}' instead of incident container '{incident_container}' — SRE approval required"

    # Only restart on the crashed container can qualify for LOW
    if parsed.verb != "restart":
        return "HIGH", f"Action '{parsed.verb}' on container requires SRE verification"

    # Confidence threshold
    if confidence < 50:
        return "HIGH", f"Model confidence ({confidence}%) is below safe autonomous threshold (50%)"

    # If the LLM itself asked for HIGH risk, respect it
    if model_risk.upper() == "HIGH":
        return "HIGH", "Model requested human SRE review"

    # Signal-based and log heuristics can ONLY escalate to HIGH
    logs_sample = stderr_logs[-2000:] if stderr_logs else ""
    high_risk_signals = (
        "EADDRINUSE",
        "address already in use",
        "Configuration validation failed",
        "FATAL",
        "permission denied",
        "EACCES",
    )
    if any(sig.lower() in logs_sample.lower() for sig in high_risk_signals):
        return "HIGH", "High-risk failure signatures (port conflict, permissions, or configuration) detected in logs"

    # If exit code indicates missing configuration or syntax errors that restart cannot fix
    if exit_code in (126, 127):
        return "HIGH", f"Exit code {exit_code} indicates missing command or permission failure"

    return "LOW", "Standard restart of crashed container with validated confidence"
