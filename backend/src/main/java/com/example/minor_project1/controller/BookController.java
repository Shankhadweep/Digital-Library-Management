package com.example.minor_project1.controller;

import com.example.minor_project1.dtos.CreateBookRequest;
import com.example.minor_project1.models.Book;
import com.example.minor_project1.services.BookCoverService;
import com.example.minor_project1.services.BookService;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.util.Collections;
import java.util.List;
import java.util.Map;

@RestController     // @Controller + @ResponseBody. Use this when you are building REST APIs
@RequestMapping("/books")       // Base URL for this controller. All the APIs in this controller will start with /books
public class BookController {

    private static Logger logger = LoggerFactory.getLogger(BookController.class); // Used to log messages for debugging and monitoring.

    @Autowired
    BookService bookService;

    @Autowired
    BookCoverService bookCoverService;

    @PostMapping("/bulk")
    public List<Book> createBooksBulk(@Valid @RequestBody List<CreateBookRequest> createBookRequests) {
        logger.info("createBooksBulk received {} items", createBookRequests != null ? createBookRequests.size() : 0);
        return bookService.createBulk(createBookRequests);
    }

    @PostMapping("")
    public Book CreateBook(@Valid @RequestBody CreateBookRequest createBookRequest) {
        logger.info("createBook received - {}", createBookRequest);
        return bookService.create(createBookRequest);
//        return bookService.create(createBookRequest.convertToBook());
    }

    @GetMapping("/all")
    public List<Book> getAllBooks(){
        return this.bookService.findAll();
    }

    @GetMapping("/genres")
    public List<String> getDistinctGenres(){
        return this.bookService.findDistinctGenres();
    }

    @GetMapping("/find-by-name")
    public List<Book> findBooks(@RequestParam("name") String name) {
        return this.bookService.findByName(name);
    }

    @GetMapping("/find-by-genre")
    public List<Book> findBooksByGenre(@RequestParam("genre") String genre){
        return this.bookService.findByGenre(genre);
    }

    @GetMapping("/cover")
    public Map<String, String> getBookCover(
            @RequestParam("title") String title,
            @RequestParam(value = "author", required = false) String author) {
        String coverUrl = bookCoverService.getCoverUrl(title, author);
        return coverUrl != null ? Map.of("coverUrl", coverUrl) : Collections.emptyMap();
    }

    @DeleteMapping("/{bookId}")
    public Map<String, Object> deleteBook(@PathVariable("bookId") Integer bookId) {
        logger.info("Admin deleting book ID #{}", bookId);
        this.bookService.deleteBook(bookId);
        return Map.of("message", "Book #" + bookId + " deleted successfully", "deletedBookId", bookId);
    }

    @DeleteMapping("/by-title")
    public Map<String, Object> deleteBooksByTitle(@RequestParam("name") String name) {
        logger.info("Admin deleting all copies of book title '{}'", name);
        int deletedCount = this.bookService.deleteBooksByTitle(name);
        return Map.of("message", "Deleted " + deletedCount + " copy/copies of '" + name + "'", "deletedCount", deletedCount);
    }

}
