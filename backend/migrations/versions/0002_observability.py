"""Add agent observability and audit data.

Revision ID: 0002_observability
Revises: 0001_member1_core
"""
from alembic import op
import sqlalchemy as sa

revision = "0002_observability"
down_revision = "0001_member1_core"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("agent_sessions",
        sa.Column("session_id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_agent_sessions_user_id", "agent_sessions", ["user_id"])
    op.create_table("agent_runs",
        sa.Column("run_id", sa.String(36), primary_key=True),
        sa.Column("session_id", sa.String(36), sa.ForeignKey("agent_sessions.session_id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("request", sa.Text(), nullable=False),
        sa.Column("intent", sa.String(120)),
        sa.Column("status", sa.String(24), nullable=False, server_default="ok"),
        sa.Column("latency_ms", sa.Float(), nullable=False, server_default="0"),
        sa.Column("final_response", sa.Text()),
        sa.Column("error", sa.Text()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    for col in ("session_id", "user_id", "status", "created_at"):
        op.create_index(f"ix_agent_runs_{col}", "agent_runs", [col])
    op.create_table("tool_calls",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("run_id", sa.String(36), sa.ForeignKey("agent_runs.run_id", ondelete="CASCADE"), nullable=False),
        sa.Column("tool", sa.String(120), nullable=False),
        sa.Column("input", sa.JSON(), nullable=False),
        sa.Column("output", sa.JSON(), nullable=False),
        sa.Column("status", sa.String(12), nullable=False, server_default="ok"),
        sa.Column("latency_ms", sa.Float(), nullable=False, server_default="0"),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_tool_calls_run_id", "tool_calls", ["run_id"])
    op.create_index("ix_tool_calls_tool", "tool_calls", ["tool"])
    op.create_table("audit_logs",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("action", sa.String(80), nullable=False),
        sa.Column("resource_type", sa.String(80), nullable=False),
        sa.Column("resource_id", sa.String(80)),
        sa.Column("detail", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    for col in ("user_id", "action", "created_at"):
        op.create_index(f"ix_audit_logs_{col}", "audit_logs", [col])


def downgrade():
    for col in ("created_at", "action", "user_id"):
        op.drop_index(f"ix_audit_logs_{col}", table_name="audit_logs")
    op.drop_table("audit_logs")
    op.drop_index("ix_tool_calls_tool", table_name="tool_calls")
    op.drop_index("ix_tool_calls_run_id", table_name="tool_calls")
    op.drop_table("tool_calls")
    for col in ("created_at", "status", "user_id", "session_id"):
        op.drop_index(f"ix_agent_runs_{col}", table_name="agent_runs")
    op.drop_table("agent_runs")
    op.drop_index("ix_agent_sessions_user_id", table_name="agent_sessions")
    op.drop_table("agent_sessions")
