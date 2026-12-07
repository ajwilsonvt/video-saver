// Wraps the REST API. Resolves with response data; rejects with the server's
// { error, message, fields } body, or a friendly message if it is unreachable.
(function () {
    'use strict';

    angular.module('videoSaver').factory('VideoApi', ['$http', '$q', function ($http, $q) {
        function data(response) {
            return response.data;
        }

        function failure(response) {
            if (response && response.data && response.data.message) {
                return $q.reject(response.data);
            }
            return $q.reject({ message: 'The server could not be reached. Check that it is running and try again.' });
        }

        return {
            list: function (filter) {
                return $http.get('/api/videos', { params: filter }).then(data, failure);
            },
            get: function (id) {
                return $http.get('/api/videos/' + encodeURIComponent(id)).then(data, failure);
            },
            create: function (video) {
                return $http.post('/api/videos', video).then(data, failure);
            },
            update: function (id, video) {
                return $http.put('/api/videos/' + encodeURIComponent(id), video).then(data, failure);
            },
            remove: function (id) {
                return $http['delete']('/api/videos/' + encodeURIComponent(id)).then(data, failure);
            },
            tags: function () {
                return $http.get('/api/tags').then(data, failure);
            },
            resolve: function (url) {
                return $http.post('/api/resolve', { url: url }).then(data, failure);
            }
        };
    }]);
}());
