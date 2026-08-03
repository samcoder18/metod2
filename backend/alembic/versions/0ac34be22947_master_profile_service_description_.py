"""master profile, service description, reviews

Revision ID: 0ac34be22947
Revises: 6e194d9f5bf9
Create Date: 2026-08-03 21:31:25.228977

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0ac34be22947'
down_revision: Union[str, None] = '6e194d9f5bf9'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("masters", sa.Column("photo_url", sa.String(255), nullable=True))
    op.add_column("masters", sa.Column("bio", sa.String(1000), nullable=True))
    op.add_column("masters", sa.Column("city", sa.String(120), nullable=True))
    op.add_column("masters", sa.Column("experience_years", sa.Integer(), nullable=True))
    op.add_column("services", sa.Column("description", sa.String(1000), nullable=True))
    op.create_table(
        "reviews",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("master_id", sa.Integer(), sa.ForeignKey("masters.id", ondelete="CASCADE"), nullable=False),
        sa.Column("booking_id", sa.Integer(), sa.ForeignKey("bookings.id", ondelete="CASCADE"), nullable=False),
        sa.Column("client_name", sa.String(255), nullable=False),
        sa.Column("rating", sa.Integer(), nullable=True),
        sa.Column("text", sa.String(2000), nullable=True),
        sa.Column("status", sa.String(16), nullable=False, server_default="pending"),
        sa.Column("token", sa.String(64), nullable=False),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_reviews_master_id", "reviews", ["master_id"])
    op.create_index("ix_reviews_token", "reviews", ["token"], unique=True)
    op.create_unique_constraint("uq_reviews_booking_id", "reviews", ["booking_id"])


def downgrade() -> None:
    op.drop_table("reviews")
    op.drop_column("services", "description")
    for col in ("experience_years", "city", "bio", "photo_url"):
        op.drop_column("masters", col)
