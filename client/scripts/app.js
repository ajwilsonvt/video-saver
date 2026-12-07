// Video Saver: AngularJS client for the /api endpoints.
(function () {
    'use strict';

    angular.module('videoSaver', ['ngRoute'])
        .config(['$routeProvider', '$sceDelegateProvider', function ($routeProvider, $sceDelegateProvider) {
            // Iframes may only load the two provider players; every other URL
            // is refused by Angular before it reaches the DOM.
            $sceDelegateProvider.resourceUrlWhitelist([
                'self',
                'https://www.youtube-nocookie.com/embed/**',
                'https://player.vimeo.com/video/**'
            ]);

            $routeProvider
                .when('/', { templateUrl: 'views/library.html', controller: 'LibraryController', controllerAs: 'vm' })
                .when('/videos/new', { templateUrl: 'views/form.html', controller: 'FormController', controllerAs: 'vm' })
                .when('/videos/:id', { templateUrl: 'views/detail.html', controller: 'DetailController', controllerAs: 'vm' })
                .when('/videos/:id/edit', { templateUrl: 'views/form.html', controller: 'FormController', controllerAs: 'vm' })
                .otherwise({ redirectTo: '/' });
        }])
        .constant('STATUSES', [
            { value: 'unwatched', label: 'To watch' },
            { value: 'watching', label: 'Watching' },
            { value: 'watched', label: 'Watched' }
        ])
        .filter('statusLabel', ['STATUSES', function (STATUSES) {
            return function (value) {
                for (var i = 0; i < STATUSES.length; i++) {
                    if (STATUSES[i].value === value) {
                        return STATUSES[i].label;
                    }
                }
                return value;
            };
        }]);
}());
