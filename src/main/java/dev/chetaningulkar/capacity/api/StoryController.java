package dev.chetaningulkar.capacity.api;

import dev.chetaningulkar.capacity.api.dto.StoryRequest;
import dev.chetaningulkar.capacity.model.Story;
import dev.chetaningulkar.capacity.model.StorySummary;
import dev.chetaningulkar.capacity.service.StoryService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Sprint stories, and the totals derived from them.
 */
@RestController
@RequestMapping("/api")
public class StoryController {

    private final StoryService storyService;

    public StoryController(StoryService storyService) {
        this.storyService = storyService;
    }

    @GetMapping("/sprints/{sprintId}/stories")
    public List<Story> listStories(@PathVariable Long sprintId) {
        return storyService.listStories(sprintId);
    }

    /** Committed and delivered points, derived rather than typed in. */
    @GetMapping("/sprints/{sprintId}/stories/summary")
    public StorySummary summary(@PathVariable Long sprintId) {
        return storyService.summarise(sprintId);
    }

    @PostMapping("/sprints/{sprintId}/stories")
    @ResponseStatus(HttpStatus.CREATED)
    public Story addStory(@PathVariable Long sprintId, @Valid @RequestBody StoryRequest request) {
        return storyService.addStory(sprintId, request);
    }

    @PutMapping("/stories/{storyId}")
    public Story updateStory(@PathVariable Long storyId, @Valid @RequestBody StoryRequest request) {
        return storyService.updateStory(storyId, request);
    }

    @DeleteMapping("/stories/{storyId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteStory(@PathVariable Long storyId) {
        storyService.deleteStory(storyId);
    }
}

