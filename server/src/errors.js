'use strict';

/** A client mistake, reported as JSON with an HTTP status and a stable code. */
class ApiError extends Error {
    constructor(status, code, message, details) {
        super(message);
        this.status = status;
        this.code = code;
        this.details = details || {};
    }
}

/** One or more invalid request fields: [{ field, code, message }]. */
class ValidationError extends ApiError {
    constructor(fields) {
        super(400, 'validation_failed', 'Some fields are invalid.', { fields: fields });
    }

    static single(field, code, message) {
        return new ValidationError([{ field: field, code: code, message: message }]);
    }
}

module.exports = { ApiError, ValidationError };
