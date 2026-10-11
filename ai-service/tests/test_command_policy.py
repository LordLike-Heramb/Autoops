import sys
import os

# Add ai-service to python path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from services.command_policy import parse_docker_command, evaluate_command_risk


def test_valid_restart():
    parsed = parse_docker_command("docker restart crashy-demo", default_target="crashy-demo")
    assert parsed.is_valid is True
    assert parsed.verb == "restart"
    assert parsed.target == "crashy-demo"

    risk, _ = evaluate_command_risk(
        "docker restart crashy-demo",
        incident_container="crashy-demo",
        model_risk="LOW",
        confidence=90,
    )
    assert risk == "LOW"


def test_command_chaining_blocked():
    commands = [
        "docker restart crashy-demo && docker stop autoops-mongo",
        "docker restart crashy-demo; rm -rf /",
        "docker restart crashy-demo | grep ok",
        "docker restart `whoami`",
        "docker restart $(whoami)",
    ]
    for cmd in commands:
        parsed = parse_docker_command(cmd, default_target="crashy-demo")
        assert parsed.is_valid is False
        risk, _ = evaluate_command_risk(cmd, incident_container="crashy-demo", model_risk="LOW", confidence=90)
        assert risk == "HIGH"


def test_protected_autoops_containers_blocked():
    targets = ["autoops-mongo", "autoops-chromadb", "autoops-ai-service", "autoops-gateway", "autoops-client"]
    for target in targets:
        parsed = parse_docker_command(f"docker restart {target}", default_target=target)
        assert parsed.is_valid is False
        assert "protected" in parsed.error.lower()


def test_different_target_forces_high_risk():
    risk, expl = evaluate_command_risk(
        "docker restart other-api",
        incident_container="crashy-demo",
        model_risk="LOW",
        confidence=90,
    )
    assert risk == "HIGH"
    assert "instead of incident container" in expl


def test_non_restart_verbs_force_high_risk():
    for verb in ["stop", "start", "update"]:
        risk, _ = evaluate_command_risk(
            f"docker {verb} crashy-demo",
            incident_container="crashy-demo",
            model_risk="LOW",
            confidence=90,
        )
        assert risk == "HIGH"


def test_low_confidence_forces_high_risk():
    risk, _ = evaluate_command_risk(
        "docker restart crashy-demo",
        incident_container="crashy-demo",
        model_risk="LOW",
        confidence=30,
    )
    assert risk == "HIGH"


def test_typeerror_does_not_override_high_risk_actions():
    # Buggy workload outputs TypeError in logs while proposing docker stop
    risk, _ = evaluate_command_risk(
        "docker stop crashy-demo",
        incident_container="crashy-demo",
        model_risk="LOW",
        confidence=95,
        stderr_logs="TypeError: Cannot read properties of undefined",
    )
    assert risk == "HIGH"


def test_eaddrinuse_escalates_to_high_risk():
    risk, _ = evaluate_command_risk(
        "docker restart crashy-demo",
        incident_container="crashy-demo",
        model_risk="LOW",
        confidence=95,
        stderr_logs="Error: listen EADDRINUSE: address already in use :::4000",
    )
    assert risk == "HIGH"


def test_option_parsing():
    parsed = parse_docker_command("docker restart -t 15 crashy-demo")
    assert parsed.is_valid is True
    assert parsed.target == "crashy-demo"
    assert parsed.options.get("timeout") == 15


if __name__ == "__main__":
    test_valid_restart()
    test_command_chaining_blocked()
    test_protected_autoops_containers_blocked()
    test_different_target_forces_high_risk()
    test_non_restart_verbs_force_high_risk()
    test_low_confidence_forces_high_risk()
    test_typeerror_does_not_override_high_risk_actions()
    test_eaddrinuse_escalates_to_high_risk()
    test_option_parsing()
    print("All 9 command policy unit tests passed successfully!")
