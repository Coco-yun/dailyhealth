import argparse
from getpass import getpass

from app import create_app
from app.extensions import db
from app.models import User


def main():
    parser = argparse.ArgumentParser(description="DailyHealth API administration")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("init-db", help="Create database tables")
    create = sub.add_parser("create-user", help="Create a user with a hashed password")
    create.add_argument("--username", required=True)
    create.add_argument("--name", required=True)
    create.add_argument("--class-name", default="")
    create.add_argument("--role", choices=["admin", "user"], default="user")
    args = parser.parse_args()

    app = create_app()
    with app.app_context():
        if args.command == "init-db":
            db.create_all()
            print("Database tables created.")
            return

        db.create_all()
        if User.query.filter_by(username=args.username).first():
            raise SystemExit("Username already exists.")
        password = getpass("Set password (8-128 characters): ")
        confirm = getpass("Confirm password: ")
        if password != confirm or not 8 <= len(password) <= 128:
            raise SystemExit("Password mismatch or invalid length.")
        user = User(username=args.username, name=args.name, class_name=args.class_name, role=args.role)
        user.set_password(password)
        db.session.add(user)
        db.session.commit()
        print(f"Created {args.role} account: {args.username}")


if __name__ == "__main__":
    main()
