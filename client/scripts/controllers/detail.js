(function () {
    'use strict';

    angular.module('videoSaver').controller('DetailController', ['VideoApi', 'STATUSES', '$routeParams', '$location', function (VideoApi, STATUSES, $routeParams, $location) {
        var vm = this;
        vm.statuses = STATUSES;
        vm.state = 'loading';
        vm.confirmingDelete = false;

        VideoApi.get($routeParams.id).then(function (video) {
            vm.video = video;
            vm.state = 'ready';
        }, function (error) {
            vm.error = error.message;
            vm.state = 'error';
        });

        vm.setStatus = function (status) {
            var v = vm.video;
            VideoApi.update(v.id, { url: v.url, title: v.title, notes: v.notes, tags: v.tags, source: v.source, status: status })
                .then(function (updated) {
                    vm.video = updated;
                }, function (error) {
                    vm.error = error.message;
                });
        };

        vm.remove = function () {
            VideoApi.remove(vm.video.id).then(function () {
                $location.path('/');
            }, function (error) {
                vm.error = error.message;
                vm.confirmingDelete = false;
            });
        };
    }]);
}());
