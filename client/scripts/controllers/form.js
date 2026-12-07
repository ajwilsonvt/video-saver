(function () {
    'use strict';

    angular.module('videoSaver').controller('FormController', ['VideoApi', 'STATUSES', '$routeParams', '$location', function (VideoApi, STATUSES, $routeParams, $location) {
        var vm = this;
        vm.id = $routeParams.id;
        vm.statuses = STATUSES;
        vm.video = { url: '', title: '', notes: '', source: '', status: 'unwatched' };
        vm.tagText = '';
        vm.fieldErrors = {};
        vm.state = vm.id ? 'loading' : 'ready';

        if (vm.id) {
            VideoApi.get(vm.id).then(function (video) {
                vm.video = video;
                vm.tagText = video.tags.join(', ');
                vm.state = 'ready';
            }, function (error) {
                vm.error = error.message;
                vm.state = 'error';
            });
        }

        function showErrors(error) {
            vm.error = error.message;
            vm.fieldErrors = {};
            (error.fields || []).forEach(function (field) {
                vm.fieldErrors[field.field] = field.message;
            });
            vm.duplicateId = error.existingId || null;
        }

        // Shows the canonical link, provider and suggested title before saving.
        vm.check = function () {
            vm.preview = null;
            vm.duplicateId = null;
            if (!vm.video.url) {
                return;
            }
            vm.checking = true;
            VideoApi.resolve(vm.video.url).then(function (preview) {
                vm.fieldErrors = {};
                vm.error = null;
                vm.preview = preview;
                if (!vm.video.title && preview.title) {
                    vm.video.title = preview.title;
                }
                vm.duplicateId = preview.duplicateOf !== vm.id ? preview.duplicateOf : null;
            }, showErrors)['finally'](function () {
                vm.checking = false;
            });
        };

        vm.save = function () {
            var payload = {
                url: vm.video.url,
                title: vm.video.title,
                notes: vm.video.notes,
                source: vm.video.source,
                status: vm.video.status,
                tags: vm.tagText.split(',').map(function (tag) { return tag.trim(); }).filter(Boolean)
            };
            vm.saving = true;
            var request = vm.id ? VideoApi.update(vm.id, payload) : VideoApi.create(payload);
            request.then(function (video) {
                $location.path('/videos/' + video.id);
            }, showErrors)['finally'](function () {
                vm.saving = false;
            });
        };
    }]);
}());
