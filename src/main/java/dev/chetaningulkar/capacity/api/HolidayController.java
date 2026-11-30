package dev.chetaningulkar.capacity.api;

import dev.chetaningulkar.capacity.api.dto.CreateHolidayRequest;
import dev.chetaningulkar.capacity.model.PublicHoliday;
import dev.chetaningulkar.capacity.service.HolidayService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api")
public class HolidayController {

    private final HolidayService holidayService;

    public HolidayController(HolidayService holidayService) {
        this.holidayService = holidayService;
    }

    @GetMapping("/teams/{teamId}/holidays")
    public List<PublicHoliday> listHolidays(@PathVariable Long teamId) {
        return holidayService.listHolidays(teamId);
    }

    @PostMapping("/teams/{teamId}/holidays")
    @ResponseStatus(HttpStatus.CREATED)
    public PublicHoliday addHoliday(@PathVariable Long teamId,
                                    @Valid @RequestBody CreateHolidayRequest request) {
        return holidayService.addHoliday(teamId, request);
    }

    @DeleteMapping("/holidays/{holidayId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteHoliday(@PathVariable Long holidayId) {
        holidayService.deleteHoliday(holidayId);
    }
}

