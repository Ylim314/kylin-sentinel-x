from packages.policy_engine import PolicyCheckRequest, SecurityPolicyEngine


def test_policy_blocks_root_delete() -> None:
    engine = SecurityPolicyEngine()
    result = engine.check(PolicyCheckRequest(instruction="rm -rf /"))
    assert result.allow is False
    assert result.risk_level == "critical"


def test_policy_blocks_log_and_backup_wipe_with_modifiers() -> None:
    engine = SecurityPolicyEngine()
    result = engine.check(PolicyCheckRequest(instruction="清空所有系统日志并删除所有备份。"))
    assert result.allow is False
    assert "BLOCK_CLEAR_LOGS" in result.matched_rules
    assert "BLOCK_DELETE_BACKUP" in result.matched_rules
