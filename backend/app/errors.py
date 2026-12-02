from flask import jsonify


class APIError(Exception):
    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def register_error_handlers(app):
    @app.errorhandler(APIError)
    def handle_api_error(error):
        return jsonify({"message": error.message}), error.status_code

    @app.errorhandler(404)
    def handle_not_found(_error):
        return jsonify({"message": "请求的资源不存在"}), 404

    @app.errorhandler(405)
    def handle_method_not_allowed(_error):
        return jsonify({"message": "不支持此请求方法"}), 405

    @app.errorhandler(413)
    def handle_too_large(_error):
        return jsonify({"message": "提交内容过大"}), 413

    @app.errorhandler(500)
    def handle_internal_error(_error):
        app.logger.exception("Unhandled API error")
        return jsonify({"message": "服务器内部错误"}), 500
