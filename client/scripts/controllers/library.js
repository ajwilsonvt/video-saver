(function () {
    'use strict';

    angular.module('videoSaver').controller('LibraryController', ['VideoApi', 'STATUSES', '$timeout', function (VideoApi, STATUSES, $timeout) {
        var vm = this;
        var pending = null;
        vm.statuses = STATUSES;
        vm.filter = { q: '', tag: '', status: '' };
        vm.state = 'loading';

        function compact(filter) {
            var params = {};
            angular.forEach(filter, function (value, key) {
                if (value) {
                    params[key] = value;
                }
            });
            return params;
        }

        vm.load = function () {
            vm.state = 'loading';
            VideoApi.list(compact(vm.filter)).then(function (videos) {
                vm.videos = videos;
                vm.state = videos.length ? 'ready' : 'empty';
            }, function (error) {
                vm.error = error.message;
                vm.state = 'error';
            });
            VideoApi.tags().then(function (tags) {
                vm.tags = tags;
            });
        };

        vm.search = function () {
            if (pending) {
                $timeout.cancel(pending);
            }
            pending = $timeout(vm.load, 250);
        };

        vm.toggleTag = function (tag) {
            vm.filter.tag = vm.filter.tag === tag ? '' : tag;
            vm.load();
        };

        vm.isFiltered = function () {
            return Boolean(vm.filter.q || vm.filter.tag || vm.filter.status);
        };

        vm.clear = function () {
            vm.filter = { q: '', tag: '', status: '' };
            vm.load();
        };

        vm.load();
    }]);
}());
