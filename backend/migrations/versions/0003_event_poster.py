"""Store the optional poster used by the event form."""

from alembic import op
import sqlalchemy as sa

revision = "0003_event_poster"
down_revision = "0002_observability"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("events", sa.Column("poster_url", sa.Text(), nullable=True))


def downgrade():
    op.drop_column("events", "poster_url")
