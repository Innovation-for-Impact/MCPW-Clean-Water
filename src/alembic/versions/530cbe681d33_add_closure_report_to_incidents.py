"""add closure_report to incidents

Revision ID: 530cbe681d33
Revises: e7f2a3b4c5d6
Create Date: 2026-12-03 13:09:26.040040

"""

from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "530cbe681d33"
down_revision: Union[str, Sequence[str], None] = "e7f2a3b4c5d6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("incidents", sa.Column("closure_report", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("incidents", "closure_report")
